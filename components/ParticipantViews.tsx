"use client";

import { ParticipantView, type useCallStateHooks } from "@stream-io/video-react-sdk";
import { SfuModels } from "@stream-io/video-client";
import { ChevronLeft, ChevronRight, MicOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type Participant = ReturnType<ReturnType<typeof useCallStateHooks>["useParticipants"]>[number];

export const ParticipantTile = ({
  participant,
  trackType = "videoTrack",
  labelPosition = "bottom",
  className = "",
}: {
  participant: Participant;
  trackType?: "videoTrack" | "screenShareTrack";
  labelPosition?: "top" | "bottom";
  className?: string;
}) => (
  <div
    className={`relative h-full w-full min-h-0 min-w-0 overflow-hidden rounded-[24px] bg-[#202020] ${className}`}
  >
    <ParticipantView
      participant={participant}
      trackType={trackType}
      ParticipantViewUI={null}
      className="h-full w-full"
    />
    <span
      className={`absolute left-2 max-w-[80%] truncate rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-xs text-white backdrop-blur-md ${
        labelPosition === "top" ? "top-2" : "bottom-2"
      }`}
    >
      {participant.name || participant.userId}
      {participant.isLocalParticipant ? " · You" : ""}
    </span>
    {!participant.publishedTracks.includes(SfuModels.TrackType.AUDIO) && (
      <span
        className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md"
        aria-label="Microphone muted"
      >
        <MicOff size={14} aria-hidden="true" />
      </span>
    )}
  </div>
);

export const ParticipantStrip = ({ participants }: { participants: Participant[] }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);
    return () => observer.disconnect();
  }, [participants.length, updateScrollState]);

  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: "smooth" });
  };

  if (participants.length === 0) return null;

  return (
    <div className="relative h-24 w-full min-w-0 shrink-0 overflow-hidden sm:h-28">
      <div
        ref={scrollerRef}
        onScroll={updateScrollState}
        className="flex h-full w-full min-w-0 snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Other participants"
      >
        {participants.map((participant) => (
          <div
            key={participant.sessionId}
            className="h-full w-[calc((100%-0.5rem)/2)] shrink-0 snap-start sm:w-[calc((100%-1.5rem)/4)]"
          >
            <ParticipantTile participant={participant} />
          </div>
        ))}
      </div>

      {canScrollLeft && (
        <button
          type="button"
          aria-label="Previous participants"
          onClick={() => scrollByPage(-1)}
          className="absolute left-1.5 top-1/2 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#141414] shadow-sm backdrop-blur-md transition hover:bg-white sm:size-9"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          aria-label="Next participants"
          onClick={() => scrollByPage(1)}
          className="absolute right-1.5 top-1/2 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#141414] shadow-sm backdrop-blur-md transition hover:bg-white sm:size-9"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

const GRID_PAGE_SIZE = 4;

const getPageGridClass = (count: number) => {
  if (count <= 1) return "grid-cols-1 grid-rows-1";
  if (count === 2) return "grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-1";
  return "grid-cols-2 grid-rows-2";
};

export const ParticipantGrid = ({ participants }: { participants: Participant[] }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activePage, setActivePage] = useState(0);

  const pages = useMemo(() => {
    const result: Participant[][] = [];
    for (let i = 0; i < participants.length; i += GRID_PAGE_SIZE) {
      result.push(participants.slice(i, i + GRID_PAGE_SIZE));
    }
    return result;
  }, [participants]);

  const totalPages = pages.length;

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || totalPages === 0) return;
    const clampedPage = Math.min(activePage, totalPages - 1);
    if (clampedPage !== activePage) {
      setActivePage(clampedPage);
      el.scrollTo({ left: clampedPage * el.clientWidth, behavior: "smooth" });
    }
  }, [activePage, totalPages]);

  const handleScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextPage = Math.round(el.scrollLeft / el.clientWidth);
    setActivePage(Math.min(Math.max(nextPage, 0), Math.max(totalPages - 1, 0)));
  }, [totalPages]);

  const goToPage = (pageIndex: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    const clamped = Math.min(Math.max(pageIndex, 0), totalPages - 1);
    setActivePage(clamped);
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
  };

  if (participants.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-[28px] bg-[#141414] text-sm text-white/60">
        Waiting for participants to join
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col gap-2">
      <div className="relative min-h-0 w-full min-w-0 flex-1 overflow-hidden">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="flex h-full w-full min-w-0 snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Participants grid"
        >
          {pages.map((pageParticipants, pageIndex) => (
            <div
              key={pageIndex}
              className={`grid h-full w-full shrink-0 snap-start gap-2.5 sm:gap-3 ${getPageGridClass(
                totalPages > 1 ? GRID_PAGE_SIZE : pageParticipants.length,
              )}`}
            >
              {pageParticipants.map((participant) => (
                <ParticipantTile
                  key={participant.sessionId}
                  participant={participant}
                  labelPosition="top"
                />
              ))}
            </div>
          ))}
        </div>

        {totalPages > 1 && activePage > 0 && (
          <button
            type="button"
            aria-label="Previous participants page"
            onClick={() => goToPage(activePage - 1)}
            className="absolute left-2 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#141414] shadow-sm backdrop-blur-md transition hover:bg-white sm:size-10"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
        )}
        {totalPages > 1 && activePage < totalPages - 1 && (
          <button
            type="button"
            aria-label="Next participants page"
            onClick={() => goToPage(activePage + 1)}
            className="absolute right-2 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white/90 text-[#141414] shadow-sm backdrop-blur-md transition hover:bg-white sm:size-10"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      {totalPages > 1 && (
        <div
          className="flex shrink-0 items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Grid pages"
        >
          {pages.map((_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === activePage}
              aria-label={`Page ${index + 1} of ${totalPages}`}
              onClick={() => goToPage(index)}
              className={`h-1.5 rounded-full transition-all ${
                index === activePage
                  ? "w-5 bg-[#141414]"
                  : "w-1.5 bg-black/20 hover:bg-black/40"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
