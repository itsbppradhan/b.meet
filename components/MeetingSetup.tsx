"use client";

import { useCall, useCallStateHooks, VideoPreview } from "@stream-io/video-react-sdk";
import { Button } from "@heroui/react";
import { Camera, CameraOff, ChevronDown, Mic, MicOff } from "lucide-react";
import { useEffect, useState } from "react";

const MeetingSetup = ({ setIsSetupComplete }: { setIsSetupComplete: (value: boolean) => void }) => {
  const [isJoining, setIsJoining] = useState(false);
  const [isPreparingDevices, setIsPreparingDevices] = useState(true);
  const [joinError, setJoinError] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isMicrophoneOn, setIsMicrophoneOn] = useState(false);
  const call = useCall();
  const { useCameraState, useMicrophoneState } = useCallStateHooks();
  const {
    camera,
    devices: cameras = [],
    selectedDevice: selectedCamera,
  } = useCameraState();
  const {
    microphone,
    devices: microphones = [],
    selectedDevice: selectedMicrophone,
  } = useMicrophoneState();

  useEffect(() => {
    let active = true;
    void Promise.all([camera.disable(), microphone.disable()])
      .catch((cause: unknown) => {
        setDeviceError(cause instanceof Error ? cause.message : "Could not prepare your devices.");
      })
      .finally(() => {
        if (active) setIsPreparingDevices(false);
      });
    return () => {
      active = false;
    };
  }, [camera, microphone]);

  if (!call) throw new Error("useCall must be used within StreamCall");

  const runDeviceAction = async (
    action: () => Promise<unknown>,
    onSuccess?: () => void,
  ) => {
    setDeviceError("");
    try {
      await action();
      onSuccess?.();
    } catch (cause) {
      setDeviceError(
        cause instanceof Error
          ? cause.message
          : "Device access failed. Check your browser permissions or join with devices off.",
      );
    }
  };

  return (
    <main className="flex min-h-dvh w-full min-w-0 flex-col items-center justify-start gap-5 bg-[#F4F4F2] px-4 pb-32 pt-6 text-[#141414] sm:justify-center sm:py-8 sm:pb-8">
      <header className="w-full text-center">
        <p className="text-sm text-zinc-500">Almost there</p>
        <h1 className="mt-1 text-3xl font-medium tracking-tight">Ready to join?</h1>
      </header>

      <div className="grid w-full min-w-0 max-w-6xl items-center gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.8fr)] lg:gap-8">
        <div className="meeting-setup-stage aspect-video w-full min-w-0 max-w-4xl overflow-hidden rounded-[28px] bg-[#141414] lg:max-w-none">
          {!isCameraOn ? (
            <div className="flex aspect-video items-center justify-center text-sm text-white/65">
              Your camera is off
            </div>
          ) : (
            <VideoPreview className="meeting-setup-preview" />
          )}
        </div>

        <div className="flex w-full min-w-0 flex-col gap-4">
          <div className="flex w-full flex-wrap items-center justify-center gap-3 lg:grid lg:grid-cols-2">
            <Button
              className={`h-12 min-w-0 flex-1 rounded-full px-4 sm:flex-none sm:px-5 lg:w-full ${!isMicrophoneOn ? "bg-white text-[#141414]" : "bg-[#DCE5E1] text-[#141414]"}`}
              isDisabled={isPreparingDevices}
              onPress={() =>
                runDeviceAction(
                  () => (isMicrophoneOn ? microphone.disable() : microphone.enable()),
                  () => setIsMicrophoneOn((enabled) => !enabled),
                )
              }
            >
              {!isMicrophoneOn ? <MicOff size={17} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
              {!isMicrophoneOn ? "Turn mic on" : "Turn mic off"}
            </Button>
            <Button
              className={`h-12 min-w-0 flex-1 rounded-full px-4 sm:flex-none sm:px-5 lg:w-full ${!isCameraOn ? "bg-white text-[#141414]" : "bg-[#DCE5E1] text-[#141414]"}`}
              isDisabled={isPreparingDevices}
              onPress={() =>
                runDeviceAction(
                  () => (isCameraOn ? camera.disable() : camera.enable()),
                  () => setIsCameraOn((enabled) => !enabled),
                )
              }
            >
              {!isCameraOn ? (
                <CameraOff className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              ) : (
                <Camera className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              )}
              {!isCameraOn ? "Turn camera on" : "Turn camera off"}
            </Button>
          </div>

          <div className="grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {cameras.length > 0 && (
              <label className="flex min-w-0 flex-col gap-2 text-xs font-medium text-zinc-600">
                Camera
                <span className="relative min-w-0">
                  <select
                    aria-label="Select camera"
                    value={selectedCamera || ""}
                    onChange={(event) => runDeviceAction(() => camera.select(event.target.value || undefined))}
                    className="h-11 w-full min-w-0 appearance-none truncate rounded-full border border-black/10 bg-white px-4 pr-10 text-sm text-[#141414] outline-none focus:border-black/40"
                  >
                    {cameras.map((device, index) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Camera ${index + 1}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                </span>
              </label>
            )}
            {microphones.length > 0 && (
              <label className="flex min-w-0 flex-col gap-2 text-xs font-medium text-zinc-600">
                Microphone
                <span className="relative min-w-0">
                  <select
                    aria-label="Select microphone"
                    value={selectedMicrophone || ""}
                    onChange={(event) => runDeviceAction(() => microphone.select(event.target.value || undefined))}
                    className="h-11 w-full min-w-0 appearance-none truncate rounded-full border border-black/10 bg-white px-4 pr-10 text-sm text-[#141414] outline-none focus:border-black/40"
                  >
                    {microphones.map((device, index) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Microphone ${index + 1}`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                </span>
              </label>
            )}
          </div>

          {deviceError && <p role="alert" className="w-full text-center text-sm text-[#A53F35] lg:text-left">{deviceError}</p>}
          {joinError && <p role="alert" className="w-full text-center text-sm text-[#A53F35] lg:text-left">{joinError}</p>}
          <div className="fixed inset-x-0 bottom-0 z-30 flex w-full justify-center border-t border-black/5 bg-[#F4F4F2]/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:w-full sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <Button
              className="h-12 w-full max-w-4xl rounded-full bg-[#141414] font-medium text-white sm:w-auto sm:px-8 lg:max-w-none lg:w-full"
              isLoading={isJoining}
              isDisabled={isJoining || isPreparingDevices}
              onPress={async () => {
                setJoinError("");
                setIsJoining(true);
                try {
                  await call.join();
                  setIsSetupComplete(true);
                } catch (cause) {
                  setJoinError(cause instanceof Error ? cause.message : "Could not join this meeting.");
                } finally {
                  setIsJoining(false);
                }
              }}
            >
              Join Meeting
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
};

export default MeetingSetup;
