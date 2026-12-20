"use client";

import { ParticipantView, type useCallStateHooks } from "@stream-io/video-react-sdk";
import { Captions, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

type Participant = ReturnType<ReturnType<typeof useCallStateHooks>["useParticipants"]>[number];

type Transform = {
  scale: number;
  x: number;
  y: number;
};

type Point = {
  x: number;
  y: number;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const DOUBLE_TAP_ZOOM = 2;
const WHEEL_SENSITIVITY = 0.002;
const DOUBLE_TAP_DELAY_MS = 300;
const TAP_MOVE_THRESHOLD_PX = 8;

const clampScale = (value: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

const getDistance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);

const getMidpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

const getRenderedVideoSize = (
  viewport: HTMLElement | null,
): { containerW: number; containerH: number; fitW: number; fitH: number } => {
  if (!viewport) {
    return { containerW: 0, containerH: 0, fitW: 0, fitH: 0 };
  }
  const rect = viewport.getBoundingClientRect();
  const containerW = rect.width;
  const containerH = rect.height;
  const video = viewport.querySelector("video");
  const videoW = video?.videoWidth ?? 0;
  const videoH = video?.videoHeight ?? 0;

  if (videoW > 0 && videoH > 0 && containerW > 0 && containerH > 0) {
    const videoRatio = videoW / videoH;
    const containerRatio = containerW / containerH;
    if (videoRatio > containerRatio) {
      return { containerW, containerH, fitW: containerW, fitH: containerW / videoRatio };
    }
    return { containerW, containerH, fitW: containerH * videoRatio, fitH: containerH };
  }

  return { containerW, containerH, fitW: containerW, fitH: containerH };
};

const clampTransform = (next: Transform, viewport: HTMLElement | null): Transform => {
  const scale = clampScale(next.scale);
  if (scale <= MIN_ZOOM) {
    return { scale: MIN_ZOOM, x: 0, y: 0 };
  }
  const { containerW, containerH, fitW, fitH } = getRenderedVideoSize(viewport);
  if (containerW <= 0 || containerH <= 0) {
    return { scale, x: 0, y: 0 };
  }
  const maxX = Math.max(0, (fitW * scale - containerW) / 2);
  const maxY = Math.max(0, (fitH * scale - containerH) / 2);
  return {
    scale,
    x: Math.min(maxX, Math.max(-maxX, next.x)),
    y: Math.min(maxY, Math.max(-maxY, next.y)),
  };
};

const zoomAroundPoint = (
  current: Transform,
  targetScale: number,
  clientX: number,
  clientY: number,
  viewport: HTMLElement | null,
): Transform => {
  const nextScale = clampScale(targetScale);
  if (!viewport || nextScale <= MIN_ZOOM) {
    return { scale: MIN_ZOOM, x: 0, y: 0 };
  }
  const rect = viewport.getBoundingClientRect();
  const px = clientX - (rect.left + rect.width / 2);
  const py = clientY - (rect.top + rect.height / 2);
  const ratio = nextScale / current.scale;
  const x = px - (px - current.x) * ratio;
  const y = py - (py - current.y) * ratio;
  return clampTransform({ scale: nextScale, x, y }, viewport);
};

interface ScreenShareStageProps {
  participant: Participant;
  isRecording: boolean;
  isTranscribing: boolean;
  captionText?: string;
}

const ScreenShareStage = ({
  participant,
  isRecording,
  isTranscribing,
  captionText,
}: ScreenShareStageProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef<Transform>({ scale: 1, x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, Point>>(new Map());
  const dragStartRef = useRef<{ pointerId: number; point: Point; transform: Transform; moved: boolean } | null>(null);
  const pinchStartRef = useRef<{ distance: number; midpoint: Point; transform: Transform } | null>(null);
  const lastTapRef = useRef<{ time: number; point: Point } | null>(null);

  const [transform, setTransformState] = useState<Transform>({ scale: 1, x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const setTransform = useCallback((updater: Transform | ((current: Transform) => Transform)) => {
    setTransformState((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      transformRef.current = next;
      return next;
    });
  }, []);

  const resetZoom = useCallback(() => {
    setTransform({ scale: MIN_ZOOM, x: 0, y: 0 });
  }, [setTransform]);

  const stepZoom = useCallback((delta: number) => {
    setTransform((current) => {
      const snapped = Math.round((current.scale + delta) / ZOOM_STEP) * ZOOM_STEP;
      const nextScale = clampScale(snapped);
      if (nextScale <= MIN_ZOOM) return { scale: MIN_ZOOM, x: 0, y: 0 };
      const ratio = nextScale / current.scale;
      return clampTransform(
        { scale: nextScale, x: current.x * ratio, y: current.y * ratio },
        viewportRef.current,
      );
    });
  }, [setTransform]);

  const exitExpanded = useCallback(async () => {
    if (typeof document !== "undefined" && document.fullscreenElement === stageRef.current) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore if browser already exited fullscreen.
      }
    }
    setIsExpanded(false);
  }, []);

  const toggleExpanded = useCallback(async () => {
    if (isExpanded) {
      await exitExpanded();
      return;
    }
    const element = stageRef.current;
    if (element && typeof element.requestFullscreen === "function") {
      try {
        await element.requestFullscreen();
        setIsExpanded(true);
        return;
      } catch {
        // Fall back to in-app full-viewport mode (e.g. iOS Safari or blocked fullscreen).
      }
    }
    setIsExpanded(true);
  }, [exitExpanded, isExpanded]);

  useEffect(() => {
    resetZoom();
  }, [participant.sessionId, resetZoom]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = -event.deltaY * WHEEL_SENSITIVITY * (event.ctrlKey ? 2 : 1);
      const factor = Math.exp(delta);
      setTransform((current) =>
        zoomAroundPoint(current, current.scale * factor, event.clientX, event.clientY, viewport),
      );
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [setTransform]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const reclamp = () => {
      setTransform((current) => clampTransform(current, viewport));
    };

    const observer = new ResizeObserver(reclamp);
    observer.observe(viewport);

    const video = viewport.querySelector("video");
    video?.addEventListener("loadedmetadata", reclamp);
    return () => {
      observer.disconnect();
      video?.removeEventListener("loadedmetadata", reclamp);
    };
  }, [participant.sessionId, setTransform]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsExpanded(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isExpanded && !document.fullscreenElement) {
        setIsExpanded(false);
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isExpanded]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    try {
      viewport.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture errors for synthetic pointers.
    }

    const point = { x: event.clientX, y: event.clientY };
    activePointersRef.current.set(event.pointerId, point);
    const pointers = Array.from(activePointersRef.current.values());

    if (pointers.length === 2) {
      dragStartRef.current = null;
      pinchStartRef.current = {
        distance: Math.max(1, getDistance(pointers[0], pointers[1])),
        midpoint: getMidpoint(pointers[0], pointers[1]),
        transform: transformRef.current,
      };
      setIsInteracting(true);
    } else if (pointers.length === 1) {
      dragStartRef.current = {
        pointerId: event.pointerId,
        point,
        transform: transformRef.current,
        moved: false,
      };
      if (transformRef.current.scale > MIN_ZOOM) {
        setIsInteracting(true);
      }
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    const viewport = viewportRef.current;
    const point = { x: event.clientX, y: event.clientY };
    activePointersRef.current.set(event.pointerId, point);

    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length === 2 && pinchStartRef.current) {
      const distance = Math.max(1, getDistance(pointers[0], pointers[1]));
      const midpoint = getMidpoint(pointers[0], pointers[1]);
      const start = pinchStartRef.current;
      const targetScale = clampScale(start.transform.scale * (distance / start.distance));
      const zoomed = zoomAroundPoint(
        start.transform,
        targetScale,
        start.midpoint.x,
        start.midpoint.y,
        viewport,
      );
      const dx = midpoint.x - start.midpoint.x;
      const dy = midpoint.y - start.midpoint.y;
      setTransform(clampTransform({ scale: zoomed.scale, x: zoomed.x + dx, y: zoomed.y + dy }, viewport));
      return;
    }

    const drag = dragStartRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = point.x - drag.point.x;
      const dy = point.y - drag.point.y;
      if (!drag.moved && Math.hypot(dx, dy) > TAP_MOVE_THRESHOLD_PX) {
        drag.moved = true;
      }
      if (drag.transform.scale > MIN_ZOOM) {
        setTransform(
          clampTransform(
            { scale: drag.transform.scale, x: drag.transform.x + dx, y: drag.transform.y + dy },
            viewport,
          ),
        );
      }
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    try {
      if (viewport?.hasPointerCapture(event.pointerId)) {
        viewport.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors.
    }

    const drag = dragStartRef.current;
    activePointersRef.current.delete(event.pointerId);
    const remainingPointers = Array.from(activePointersRef.current.entries());

    if (remainingPointers.length < 2) {
      pinchStartRef.current = null;
    }

    if (remainingPointers.length === 1) {
      const [id, point] = remainingPointers[0];
      dragStartRef.current = {
        pointerId: id,
        point,
        transform: transformRef.current,
        moved: true,
      };
      return;
    }

    if (remainingPointers.length === 0) {
      setIsInteracting(false);
      dragStartRef.current = null;

      if (event.type === "pointerup" && drag && drag.pointerId === event.pointerId && !drag.moved) {
        const now = Date.now();
        const lastTap = lastTapRef.current;
        if (
          lastTap &&
          now - lastTap.time < DOUBLE_TAP_DELAY_MS &&
          getDistance(lastTap.point, { x: event.clientX, y: event.clientY }) < 32
        ) {
          lastTapRef.current = null;
          setTransform((current) =>
            current.scale > MIN_ZOOM
              ? { scale: MIN_ZOOM, x: 0, y: 0 }
              : zoomAroundPoint(current, DOUBLE_TAP_ZOOM, event.clientX, event.clientY, viewport),
          );
        } else {
          lastTapRef.current = { time: now, point: { x: event.clientX, y: event.clientY } };
        }
      }
    }
  };

  const isZoomed = transform.scale > MIN_ZOOM;
  const zoomPercent = Math.round(transform.scale * 100);
  const sharerName = participant.name || participant.userId || "Participant";

  return (
    <div
      ref={stageRef}
      className={`screen-share-stage flex min-h-0 min-w-0 flex-col overflow-hidden bg-[#141414] ${
        isExpanded
          ? "fixed inset-0 z-50 rounded-none pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]"
          : "relative flex-1 rounded-[28px]"
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#1B1B1B] px-3 py-2 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-medium text-white/90">
            {sharerName}
            <span className="hidden text-white/55 sm:inline"> · Sharing</span>
          </span>
          {isRecording && (
            <span
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-2 py-1 text-[11px] text-white"
              aria-label="Recording"
            >
              <span className="size-2 animate-pulse rounded-full bg-[#D16658]" />
              <span className="hidden sm:inline">Recording</span>
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className="flex items-center rounded-full border border-white/10 bg-black/35 p-0.5"
            role="group"
            aria-label="Screen share zoom controls"
          >
            <button
              type="button"
              aria-label="Zoom out screen share"
              disabled={!isZoomed}
              onClick={() => stepZoom(-ZOOM_STEP)}
              className="flex size-7 items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Reset screen share zoom (currently ${zoomPercent}%)`}
              title="Reset zoom"
              disabled={!isZoomed}
              onClick={resetZoom}
              className="min-w-11 rounded-full px-1.5 py-1 text-center text-[11px] font-medium tabular-nums text-white transition hover:bg-white/15 disabled:opacity-80 disabled:hover:bg-transparent"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              aria-label="Zoom in screen share"
              disabled={transform.scale >= MAX_ZOOM}
              onClick={() => stepZoom(ZOOM_STEP)}
              className="flex size-7 items-center justify-center rounded-full text-white transition hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent"
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            aria-label={isExpanded ? "Exit full screen" : "View screen share full screen"}
            title={isExpanded ? "Exit full screen" : "Full screen"}
            onClick={() => void toggleExpanded()}
            className="flex size-8 items-center justify-center rounded-full border border-white/10 bg-black/35 text-white transition hover:bg-white/15"
          >
            {isExpanded ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`relative min-h-0 min-w-0 flex-1 select-none overflow-hidden bg-[#141414] touch-none ${
          isZoomed ? (isInteracting ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div
          className={`h-full w-full will-change-transform ${
            isInteracting ? "transition-none" : "transition-transform duration-150 ease-out"
          }`}
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: "center center",
          }}
        >
          <ParticipantView
            participant={participant}
            trackType="screenShareTrack"
            ParticipantViewUI={null}
            className="h-full w-full"
          />
        </div>

        {isTranscribing && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex min-h-12 items-center gap-2 rounded-2xl border border-white/10 bg-black/55 px-3 text-white backdrop-blur-md">
            <Captions size={17} aria-hidden="true" />
            <p className="min-w-0 flex-1 truncate text-xs sm:text-sm">
              {captionText || "Listening for speech…"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ScreenShareStage;
