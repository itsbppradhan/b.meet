"use client";

import {
  CallingState,
  ParticipantView,
  useCall,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";
import { SfuModels } from "@stream-io/video-client";
import { approveMeetingAdmission } from "@/actions/meeting-access.actions";
import { endMeetingForEveryone } from "@/actions/chat.actions";
import {
  muteMeetingParticipant,
  muteMeetingParticipants,
  removeMeetingParticipant,
} from "@/actions/call-moderation.actions";
import {
  areBrowserNotificationsEnabled,
  showBrowserNotification,
} from "@/lib/browser-notifications";
import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import {
  Captions,
  Camera,
  CameraOff,
  Copy,
  LayoutGrid,
  Mic,
  MicOff,
  MessagesSquare,
  MonitorUp,
  Phone,
  Radio,
  Settings2,
  Users,
  UserX,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import type { MessageResponse } from "stream-chat";
import { ToastAction } from "@/components/ui/toast";
import ModalCloseButton from "@/components/ui/ModalCloseButton";
import Loader from "./Loader";
import MeetingChat from "./MeetingChat";
import { ParticipantGrid, ParticipantStrip, type Participant } from "./ParticipantViews";
import ScreenShareStage from "./ScreenShareStage";

type SidePanel = "chat" | "participants";
type Guest = { id: string; name: string; proof: string; requestId?: string };
type PendingJoinRequest = {
  id: string;
  name: string;
  username?: string;
  kind: "member" | "guest";
};

const MeetingRoom = ({ guest }: { guest?: Guest }) => {
  const searchParams = useSearchParams();
  const isPersonalRoom = searchParams.get("personal") === "true";
  const [activePanel, setActivePanel] = useState<SidePanel>("chat");
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);
  const [isGrid, setIsGrid] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [captions, setCaptions] = useState<{ text: string }[]>([]);
  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [moderatingParticipantId, setModeratingParticipantId] = useState<string>();
  const [participantToRemove, setParticipantToRemove] = useState<Participant>();
  const [actionError, setActionError] = useState("");
  const [pendingJoinRequests, setPendingJoinRequests] = useState<PendingJoinRequest[]>([]);
  const [lastRemoteSpeakerId, setLastRemoteSpeakerId] = useState<string>();
  const [canShareScreen, setCanShareScreen] = useState(false);
  const call = useCall();
  const hooks = useCallStateHooks();
  const callingState = hooks.useCallCallingState();
  const localParticipant = hooks.useLocalParticipant();
  const participants = hooks.useParticipants();
  const dominantSpeaker = hooks.useDominantSpeaker();
  const {
    camera,
    devices: cameras = [],
    selectedDevice: selectedCamera,
    optimisticIsMute: isCameraMuted,
  } = hooks.useCameraState();
  const {
    microphone,
    devices: microphones = [],
    selectedDevice: selectedMicrophone,
    optimisticIsMute: isMicMuted,
  } = hooks.useMicrophoneState();
  const { screenShare, optimisticIsMute: isScreenShareOff } = hooks.useScreenShareState();
  const router = useRouter();
  const { toast } = useToast();

  const showChatPanel = useCallback(() => {
    setUnreadMessages(0);
    setActivePanel("chat");
    setIsMobilePanelOpen(true);
  }, []);

  const handleIncomingChatMessage = useCallback((message: MessageResponse) => {
    const chatIsVisible = activePanel === "chat" &&
      (window.matchMedia("(min-width: 1024px)").matches || isMobilePanelOpen) &&
      document.visibilityState === "visible";
    if (chatIsVisible) return;

    setUnreadMessages((count) => count + 1);
    if (document.visibilityState === "visible") {
      toast({
        title: `${message.user?.name || "Someone"} sent a message`,
        description: message.text || "Open meeting chat to read the message.",
        duration: 5000,
        onClick: showChatPanel,
        action: (
          <ToastAction
            altText="Open meeting chat"
            onClick={(event) => {
              event.stopPropagation();
              showChatPanel();
            }}
          >
            Open chat
          </ToastAction>
        ),
      });
    } else if (areBrowserNotificationsEnabled()) {
      showBrowserNotification(`${message.user?.name || "Someone"} sent a message`, {
        body: message.text || "Open meeting chat to read the message.",
        tag: `chat-${call?.id ?? "meeting"}-${message.id}`,
      });
    }
  }, [activePanel, call?.id, isMobilePanelOpen, showChatPanel, toast]);

  useEffect(() => {
    setCanShareScreen(
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getDisplayMedia === "function",
    );
  }, []);

  useEffect(() => {
    if (dominantSpeaker && !dominantSpeaker.isLocalParticipant) {
      setLastRemoteSpeakerId(dominantSpeaker.sessionId);
    }
  }, [dominantSpeaker]);

  useEffect(() => {
    if (
      callingState === CallingState.LEFT &&
      !(isLeaving && actionError)
    ) {
      router.replace("/");
    }
  }, [actionError, callingState, isLeaving, router]);

  useEffect(() => {
    if (!call) return;
    const recordingSubscription = call.state.recording$.subscribe(setIsRecording);
    const transcriptionSubscription = call.state.transcribing$.subscribe(setIsTranscribing);
    const captionsSubscription = call.state.closedCaptions$.subscribe(setCaptions);
    return () => {
      recordingSubscription.unsubscribe();
      transcriptionSubscription.unsubscribe();
      captionsSubscription.unsubscribe();
    };
  }, [call]);

  useEffect(() => {
    if (!call) return;
    const subscription = call.state.custom$.subscribe((custom) => {
      setPendingJoinRequests(
        Object.entries(custom).flatMap(([key, value]) => {
          if (
            !key.startsWith("join_request_") ||
            typeof value !== "object" ||
            value === null ||
            !("status" in value) ||
            value.status !== "pending" ||
            !("kind" in value) ||
            (value.kind !== "member" && value.kind !== "guest") ||
            !("name" in value) ||
            typeof value.name !== "string"
          ) {
            return [];
          }
          return [{
            id: key.slice("join_request_".length),
            name: value.name,
            username: "username" in value && typeof value.username === "string" ? value.username : undefined,
            kind: value.kind,
          }];
        }),
      );
    });
    return () => subscription.unsubscribe();
  }, [call]);

  if (isLeaving && actionError) {
    return (
      <section className="flex min-h-screen items-center justify-center bg-[#F4F4F2] p-6">
        <div className="w-full max-w-md rounded-[28px] bg-white p-6">
          <h1 className="text-xl font-semibold text-[#141414]">Meeting ended, but chat was not cleared</h1>
          <p role="alert" className="mt-3 text-sm text-zinc-600">{actionError}</p>
          <Button
            className="mt-5 h-12 w-full rounded-full bg-[#141414] text-white"
            onPress={() => router.replace("/")}
          >
            Go to home
          </Button>
        </div>
      </section>
    );
  }
  if (callingState !== CallingState.JOINED) return <Loader />;
  if (!call) return <Loader />;

  const remoteParticipants = participants.filter((participant) => !participant.isLocalParticipant);
  const screenShareParticipant = participants.find((participant) =>
    participant.publishedTracks.includes(SfuModels.TrackType.SCREEN_SHARE),
  );
  const activeRemoteSpeaker =
    (dominantSpeaker && !dominantSpeaker.isLocalParticipant ? dominantSpeaker : undefined) ||
    remoteParticipants.find((participant) => participant.sessionId === lastRemoteSpeakerId) ||
    remoteParticipants[0];
  const orderedParticipants = [
    ...participants.filter((participant) => participant.isLocalParticipant),
    ...remoteParticipants,
  ];
  const spotlight =
    screenShareParticipant || activeRemoteSpeaker || localParticipant || participants[0];
  const spotlightTrack = screenShareParticipant ? "screenShareTrack" : "videoTrack";
  const otherParticipants = orderedParticipants.filter(
    (participant) => participant.sessionId !== spotlight?.sessionId,
  );
  const isOwner = Boolean(
    localParticipant && call.state.createdBy && localParticipant.userId === call.state.createdBy.id,
  );
  const title =
    typeof call.state.custom?.description === "string" ? call.state.custom.description : "Meeting room";
  const meetingCode =
    typeof call.state.custom?.meeting_code === "string" &&
    /^\d{9}$/.test(call.state.custom.meeting_code)
      ? call.state.custom.meeting_code
      : undefined;
  const getMeetingLink = () => new URL(
    meetingCode
      ? `/${meetingCode}`
      : `/meeting/${call.id}?type=${encodeURIComponent(call.type)}`,
    process.env.NEXT_PUBLIC_BASE_URL || window.location.origin,
  ).toString();

  const copyMeetingLink = async () => {
    try {
      await navigator.clipboard.writeText(getMeetingLink());
      toast({ title: "Meeting link copied" });
    } catch {
      toast({ title: "Could not copy the meeting link" });
    }
  };

  const runCallAction = async (label: string, action: () => Promise<unknown>) => {
    setActionError("");
    try {
      await action();
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : `${label} could not be changed.`;
      setActionError(message);
      toast({ title: `${label} could not be changed`, description: message });
      return false;
    }
  };

  const leaveMeeting = async (endForEveryone: boolean) => {
    setIsLeaving(true);
    if (endForEveryone) {
      setActionError("");
      try {
        const result = await endMeetingForEveryone(call.id, call.type);
        if (!result.ok) {
          setActionError(result.message);
          setIsLeaveDialogOpen(false);
          toast({ title: "Meeting ended, but chat could not be cleared", description: result.message });
          return;
        }
        router.replace("/");
        setIsLeaveDialogOpen(false);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Could not end the meeting.";
        setActionError(message);
        setIsLeaving(false);
        toast({ title: "Could not end the meeting", description: message });
      }
      return;
    }

    const succeeded = await runCallAction(
      "Leave meeting",
      () => call.leave(),
    );
    if (succeeded) {
      router.replace("/");
      setIsLeaveDialogOpen(false);
    }
    setIsLeaving(false);
  };

  const decideJoinRequest = async (request: PendingJoinRequest, approved: boolean) => {
    await runCallAction(
      approved ? "Approve participant" : "Decline participant",
      () => approveMeetingAdmission(call.id, call.type, request.id, approved),
    );
  };

  const moderateParticipant = async (participantId: string, action: "mute" | "remove") => {
    setModeratingParticipantId(participantId);
    const succeeded = await runCallAction(
      action === "mute" ? "Mute participant" : "Remove participant",
      () => action === "mute"
        ? muteMeetingParticipant(call.id, call.type, participantId)
        : removeMeetingParticipant(call.id, call.type, participantId),
    );
    if (succeeded) {
      toast({ title: action === "mute" ? "Participant muted" : "Participant removed" });
      if (action === "remove") setParticipantToRemove(undefined);
    }
    setModeratingParticipantId(undefined);
  };

  const muteAllParticipants = async () => {
    setModeratingParticipantId("all");
    const succeeded = await runCallAction(
      "Mute participants",
      () => muteMeetingParticipants(
        call.id,
        call.type,
        participants
          .filter((participant) => !participant.isLocalParticipant)
          .map((participant) => participant.userId),
      ),
    );
    if (succeeded) toast({ title: "Participants muted" });
    setModeratingParticipantId(undefined);
  };

  const openChatPanel = () => {
    if (!(isMobilePanelOpen && activePanel === "chat")) setUnreadMessages(0);
    toggleMobilePanel("chat");
  };

  const toggleMobilePanel = (panel: SidePanel) => {
    if (isMobilePanelOpen && activePanel === panel) {
      setIsMobilePanelOpen(false);
    } else {
      setActivePanel(panel);
      setIsMobilePanelOpen(true);
    }
  };

  const screenShareDisabled = !canShareScreen && isScreenShareOff;
  const screenShareUnavailableLabel = "Screen sharing isn't supported on this device";

  const toggleScreenShare = () => {
    if (screenShareDisabled) {
      toast({
        title: "Screen sharing isn't supported",
        description: "Try joining from a desktop browser to share your screen.",
      });
      return;
    }
    void runCallAction("Screen sharing", async () => {
      try {
        await screenShare.toggle();
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "";
        if (/getDisplayMedia|display media|not a function/i.test(message)) {
          setCanShareScreen(false);
          throw new Error(screenShareUnavailableLabel);
        }
        throw cause;
      }
    });
  };

  const isDockDocked = Boolean(screenShareParticipant) || isGrid;

  const callControlDock = (
    <div
      className={`fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-black/5 bg-white/95 p-2 backdrop-blur-xl lg:gap-2 ${
        isDockDocked
          ? "lg:static lg:mx-auto lg:shrink-0 lg:translate-x-0 lg:bg-[#F4F4F2]"
          : "lg:absolute lg:bottom-3"
      }`}
    >
      <Button
        isIconOnly
        aria-label={isMicMuted ? "Turn microphone on" : "Turn microphone off"}
        className={`size-11 min-w-11 rounded-full lg:border lg:border-black/10 lg:shadow-sm ${isMicMuted ? "bg-[#F4F4F2] text-[#141414] lg:bg-[#E8E8E6]" : "bg-[#DCE5E1] text-[#141414] lg:bg-[#C9D8D1]"}`}
        onPress={() => runCallAction("Microphone", () => microphone.toggle())}
      >
        {isMicMuted ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
      </Button>
      <Button
        isIconOnly
        aria-label={isCameraMuted ? "Turn camera on" : "Turn camera off"}
        className={`size-11 min-w-11 rounded-full lg:border lg:border-black/10 lg:shadow-sm ${isCameraMuted ? "bg-[#F4F4F2] text-[#141414] lg:bg-[#E8E8E6]" : "bg-[#DCE5E1] text-[#141414] lg:bg-[#C9D8D1]"}`}
        onPress={() => runCallAction("Camera", () => camera.toggle())}
      >
        {isCameraMuted ? <CameraOff size={18} aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}
      </Button>
      <Button
        isIconOnly
        isDisabled={screenShareDisabled}
        aria-label={
          screenShareDisabled
            ? screenShareUnavailableLabel
            : isScreenShareOff
              ? "Share screen"
              : "Stop screen sharing"
        }
        title={screenShareDisabled ? screenShareUnavailableLabel : undefined}
        className={`hidden size-11 min-w-11 rounded-full sm:flex lg:border lg:border-black/10 lg:shadow-sm ${
          screenShareDisabled
            ? "bg-[#F4F4F2] text-zinc-400 opacity-50 lg:bg-[#E8E8E6]"
            : isScreenShareOff
              ? "bg-[#F4F4F2] text-[#141414] lg:bg-[#E8E8E6]"
              : "bg-[#DCE5E1] text-[#141414] lg:bg-[#C9D8D1]"
        }`}
        onPress={toggleScreenShare}
      >
        <MonitorUp size={18} aria-hidden="true" />
      </Button>
      <Button
        isIconOnly
        aria-label={isRecording ? "Stop recording" : "Start recording"}
        className={`hidden size-11 min-w-11 rounded-full sm:flex lg:border lg:border-black/10 lg:shadow-sm ${isRecording ? "bg-[#D16658] text-white" : "bg-[#F4F4F2] text-[#141414] lg:bg-[#E8E8E6]"}`}
        onPress={() => runCallAction("Recording", () =>
          isRecording ? call.stopRecording() : call.startRecording(),
        )}
      >
        <Radio size={18} aria-hidden="true" />
      </Button>
      <Dropdown
        placement="top"
        classNames={{
          content: "min-w-52 rounded-2xl border border-black/5 bg-white p-2 text-[#141414] shadow-none",
        }}
      >
        <DropdownTrigger>
          <Button isIconOnly aria-label="More call controls" className="size-11 min-w-11 rounded-full bg-[#141414] text-white sm:hidden">
            <span className="text-xl leading-none">···</span>
          </Button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label="More call controls"
          disabledKeys={screenShareDisabled ? ["share-screen"] : []}
          className="min-w-52 rounded-2xl border border-black/5 bg-white p-2 text-[#141414]"
        >
          <DropdownItem
            key="share-screen"
            description={screenShareDisabled ? "Not supported on this device" : undefined}
            className="rounded-xl px-3 py-2 data-[disabled=true]:opacity-50 data-[hover=true]:bg-[#F4F4F2]"
            startContent={<MonitorUp size={16} aria-hidden="true" />}
            onPress={toggleScreenShare}
          >
            {isScreenShareOff ? "Share screen" : "Stop screen sharing"}
          </DropdownItem>
          <DropdownItem
            key="record"
            className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]"
            startContent={<Radio size={16} aria-hidden="true" />}
            onPress={() => runCallAction("Recording", () =>
              isRecording ? call.stopRecording() : call.startRecording(),
            )}
          >
            {isRecording ? "Stop recording" : "Start recording"}
          </DropdownItem>
          <DropdownItem
            key="captions"
            className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]"
            startContent={<Captions size={16} aria-hidden="true" />}
            onPress={() => runCallAction("Live captions", () =>
              isTranscribing ? call.stopTranscription() : call.startTranscription(),
            )}
          >
            {isTranscribing ? "Stop live captions" : "Start live captions"}
          </DropdownItem>
          <DropdownItem
            key="settings"
            className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]"
            startContent={<Settings2 size={16} aria-hidden="true" />}
            onPress={() => setIsSettingsOpen(true)}
          >
            Meeting settings
          </DropdownItem>
        </DropdownMenu>
      </Dropdown>
      <Button
        isIconOnly
        aria-label={isTranscribing ? "Stop live captions" : "Start live captions"}
        className={`hidden size-11 min-w-11 rounded-full sm:flex lg:border lg:border-black/10 lg:shadow-sm ${isTranscribing ? "bg-[#DCE5E1] text-[#141414] lg:bg-[#C9D8D1]" : "bg-[#F4F4F2] text-[#141414] lg:bg-[#E8E8E6]"}`}
        onPress={() => runCallAction("Live captions", () =>
          isTranscribing ? call.stopTranscription() : call.startTranscription(),
        )}
      >
        <Captions size={18} aria-hidden="true" />
      </Button>
      <Button
        isIconOnly
        aria-label="Meeting settings"
        className="hidden size-11 min-w-11 rounded-full bg-[#F4F4F2] text-[#141414] sm:flex lg:border lg:border-black/10 lg:bg-[#E8E8E6] lg:shadow-sm"
        onPress={() => setIsSettingsOpen(true)}
      >
        <Settings2 size={18} aria-hidden="true" />
      </Button>
      <Button
        isIconOnly
        aria-label={isGrid ? "Show speaker view" : "Show grid view"}
        className="size-11 min-w-11 rounded-full bg-[#F4F4F2] text-[#141414] lg:border lg:border-black/10 lg:bg-[#E8E8E6] lg:shadow-sm"
        onPress={() => setIsGrid((value) => !value)}
      >
        <LayoutGrid size={18} aria-hidden="true" />
      </Button>
      <Button
        isIconOnly
        aria-label="Leave meeting"
        className="size-11 min-w-11 rounded-full bg-[#D16658] text-white"
        onPress={() => setIsLeaveDialogOpen(true)}
      >
        <Phone size={18} className="rotate-[135deg]" aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <section className="flex h-dvh w-full flex-col overflow-hidden bg-white px-3 pb-3 pt-2 text-[#141414] sm:px-5 sm:pb-5">
      <header className="wco-titlebar-area wco-meeting-titlebar wco-drag-region mx-auto flex h-14 w-full max-w-[1440px] shrink-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            isIconOnly
            aria-label="Leave meeting"
            className="size-10 min-w-10 rounded-full border border-black/5 bg-[#F4F4F2] text-[#141414]"
            onPress={() => setIsLeaveDialogOpen(true)}
          >
            <X size={17} aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold sm:text-base">{title}</h1>
            <p className="truncate text-xs text-zinc-500">
              {meetingCode ? `Meeting number · ${meetingCode}` : `Anshu Meet · ${call.id}`}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            isIconOnly
            aria-label={isMobilePanelOpen && activePanel === "participants" ? "Close participants" : "Show participants"}
            className={`size-10 min-w-10 rounded-full lg:hidden ${isMobilePanelOpen && activePanel === "participants" ? "bg-[#141414] text-white" : "bg-[#F4F4F2] text-[#141414]"}`}
            onPress={() => toggleMobilePanel("participants")}
          >
            <Users size={17} aria-hidden="true" />
          </Button>
          <Button
            isIconOnly
            aria-label={
              unreadMessages > 0
                ? `Open chat, ${unreadMessages} unread messages`
                : isMobilePanelOpen && activePanel === "chat"
                  ? "Close chat"
                  : "Open chat"
            }
            className={`size-10 min-w-10 overflow-visible rounded-full lg:hidden ${isMobilePanelOpen && activePanel === "chat" ? "bg-[#141414] text-white" : "bg-[#F4F4F2] text-[#141414]"}`}
            onPress={openChatPanel}
          >
            <span className="relative flex size-5 items-center justify-center">
              <MessagesSquare size={17} aria-hidden="true" />
              {unreadMessages > 0 && (
                <span className="absolute -right-2 -top-2 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D16658] px-1 text-[9px] leading-4 text-white">
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </span>
          </Button>
          <Button
            isIconOnly
            aria-label="Copy meeting link with meeting number"
            className="size-10 min-w-10 rounded-full bg-[#F4F4F2] text-[#141414]"
            onPress={copyMeetingLink}
          >
            <Copy size={17} aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="relative flex min-h-0 min-w-0 w-full flex-col gap-3 pb-20 lg:pb-0">
          {isGrid ? (
            <>
              <ParticipantGrid participants={orderedParticipants} />
              {callControlDock}
            </>
          ) : screenShareParticipant ? (
            <>
              <ScreenShareStage
                participant={screenShareParticipant}
                isRecording={isRecording}
                isTranscribing={isTranscribing}
                captionText={captions.at(-1)?.text}
              />
              <ParticipantStrip participants={otherParticipants} />
              {callControlDock}
            </>
          ) : (
            <>
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-[28px] bg-[#141414]">
                {spotlight ? (
                  <ParticipantView
                    participant={spotlight}
                    trackType={spotlightTrack}
                    ParticipantViewUI={null}
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-white/60">
                    Waiting for participants to join
                  </div>
                )}
                <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/40 px-3 py-2 text-xs text-white backdrop-blur-md">
                  {spotlight?.name || "You"}
                </span>
                {isRecording && (
                  <span className="absolute right-3 top-3 flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-2 text-xs text-white backdrop-blur-md">
                    <span className="size-2 animate-pulse rounded-full bg-[#D16658]" />
                    Recording
                  </span>
                )}
                {isTranscribing && (
                  <div className="absolute bottom-[72px] left-3 right-3 flex min-h-12 items-center gap-2 rounded-2xl border border-white/10 bg-black/45 px-3 text-white backdrop-blur-md sm:bottom-[76px]">
                    <Captions size={17} aria-hidden="true" />
                    <p className="min-w-0 flex-1 truncate text-xs sm:text-sm">
                      {captions.at(-1)?.text || "Listening for speech…"}
                    </p>
                  </div>
                )}
                {callControlDock}
              </div>
              <ParticipantStrip participants={otherParticipants} />
            </>
          )}

        </main>

        <aside
          className={`${isMobilePanelOpen ? "fixed inset-x-2 bottom-20 top-16 flex flex-col" : "hidden"} z-20 min-h-0 overflow-hidden rounded-3xl border border-black/5 bg-[#F4F4F2] lg:static lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:inset-auto`}
        >
          <div className="hidden shrink-0 gap-2 border-b border-black/5 p-3 lg:flex" role="tablist" aria-label="Meeting panel">
            <Button
              role="tab"
              aria-selected={activePanel === "chat"}
              className={`h-10 min-w-0 flex-1 rounded-full text-sm ${activePanel === "chat" ? "bg-[#141414] text-white" : "bg-white text-[#141414]"}`}
              onPress={() => {
                setUnreadMessages(0);
                setActivePanel("chat");
              }}
            >
              <span className="min-w-0 truncate">Chat</span>
              {unreadMessages > 0 && (
                <span className="shrink-0 rounded-full bg-[#D16658] px-1.5 text-[10px] leading-5 text-white">
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </Button>
            <Button
              role="tab"
              aria-label={`Participants, ${participants.length} total${isOwner && pendingJoinRequests.length > 0 ? `, ${pendingJoinRequests.length} waiting for approval` : ""}`}
              aria-selected={activePanel === "participants"}
              className={`h-10 min-w-0 flex-1 rounded-full text-sm ${activePanel === "participants" ? "bg-[#141414] text-white" : "bg-white text-[#141414]"}`}
              onPress={() => setActivePanel("participants")}
            >
              <span className="min-w-0 truncate">Participants</span>
              <span className="shrink-0 text-xs">{participants.length}</span>
              {isOwner && pendingJoinRequests.length > 0 && (
                <span
                  title={`${pendingJoinRequests.length} waiting for approval`}
                  className="shrink-0 rounded-full bg-[#D16658]/15 px-1.5 text-[10px] leading-5 text-[#A53F35]"
                >
                  {pendingJoinRequests.length}
                </span>
              )}
            </Button>
          </div>
          <div className={`${activePanel === "chat" ? "flex" : "hidden"} min-h-0 w-full min-w-0 flex-1`}>
            <MeetingChat
              callId={call.id}
              callType={call.type}
              guest={guest}
              onClose={() => setIsMobilePanelOpen(false)}
              onIncomingMessage={handleIncomingChatMessage}
            />
          </div>
          {activePanel === "participants" && (
            <section className="flex h-full min-h-0 flex-col" aria-label="Meeting participants">
              <header className="flex h-12 shrink-0 items-center justify-between border-b border-black/5 px-3">
                <span className="text-xs font-medium text-zinc-500 lg:hidden">Participants · {participants.length}</span>
                <div className="ml-auto flex items-center gap-2">
                  {isOwner && participants.some((participant) => !participant.isLocalParticipant) && (
                    <Button
                      isIconOnly
                      aria-label="Mute all participants"
                      isDisabled={moderatingParticipantId === "all"}
                      className="size-9 min-w-9 rounded-full bg-white text-[#141414]"
                      onPress={() => void muteAllParticipants()}
                    >
                      <MicOff size={16} aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    isIconOnly
                    aria-label="Close participants"
                    className="size-9 min-w-9 rounded-full bg-white lg:hidden"
                    onPress={() => setIsMobilePanelOpen(false)}
                  >
                  <X size={16} aria-hidden="true" />
                  </Button>
                </div>
              </header>
              <ul className="space-y-2 overflow-y-auto p-3">
                  {isOwner && pendingJoinRequests.map((request) => (
                    <li key={request.id} className="rounded-2xl border border-[#D16658]/15 bg-white p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{request.name}</p>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            {request.username || (request.kind === "guest" ? "Guest" : "Keycloak member")} · Waiting for approval
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#D16658]/10 px-2 py-1 text-[10px] font-medium text-[#A53F35]">
                          Waiting
                        </span>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button
                          className="h-9 flex-1 rounded-full bg-[#141414] text-xs text-white"
                          onPress={() => decideJoinRequest(request, true)}
                        >
                          Admit
                        </Button>
                        <Button
                          className="h-9 flex-1 rounded-full bg-[#F4F4F2] text-xs text-[#141414]"
                          onPress={() => decideJoinRequest(request, false)}
                        >
                          Decline
                        </Button>
                      </div>
                    </li>
                  ))}
                  {participants.map((participant) => (
                    <li key={participant.sessionId} className="flex items-center gap-3 rounded-2xl bg-white p-3 text-sm">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#DCE5E1] font-medium">
                        {(participant.name || participant.userId).charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{participant.name || participant.userId}</span>
                      {!participant.publishedTracks.includes(SfuModels.TrackType.AUDIO) && !isOwner && (
                        <MicOff className="ml-auto shrink-0 text-zinc-500" size={15} aria-label="Microphone muted" />
                      )}
                      {isOwner && !participant.isLocalParticipant && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            isIconOnly
                            aria-label={`Mute ${participant.name || participant.userId}`}
                            isDisabled={moderatingParticipantId === participant.userId || moderatingParticipantId === "all"}
                            className="size-8 min-w-8 rounded-full bg-[#F4F4F2] text-[#141414]"
                            onPress={() => void moderateParticipant(participant.userId, "mute")}
                          >
                            <MicOff size={14} aria-hidden="true" />
                          </Button>
                          <Button
                            isIconOnly
                            aria-label={`Remove ${participant.name || participant.userId}`}
                            isDisabled={moderatingParticipantId === participant.userId}
                            className="size-8 min-w-8 rounded-full bg-[#D16658]/10 text-[#A53F35]"
                            onPress={() => setParticipantToRemove(participant)}
                          >
                            <UserX size={14} aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {actionError && <p role="alert" className="sr-only">{actionError}</p>}

      <Modal
        isOpen={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton onPress={() => setIsSettingsOpen(false)} label="Close settings" />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">
            Meeting settings
          </ModalHeader>
          <ModalBody className="space-y-4 px-6 py-3">
            {cameras.length > 0 && (
              <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                Camera
                <select
                  aria-label="Select camera"
                  value={selectedCamera || ""}
                  onChange={(event) => void runCallAction("Camera", () => camera.select(event.target.value || undefined))}
                  className="h-11 w-full min-w-0 rounded-full border border-black/10 bg-white px-4 text-sm font-normal text-[#141414] outline-none focus:border-black/40"
                >
                  {cameras.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Camera ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {microphones.length > 0 && (
              <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                Microphone
                <select
                  aria-label="Select microphone"
                  value={selectedMicrophone || ""}
                  onChange={(event) => void runCallAction("Microphone", () => microphone.select(event.target.value || undefined))}
                  className="h-11 w-full min-w-0 rounded-full border border-black/10 bg-white px-4 text-sm font-normal text-[#141414] outline-none focus:border-black/40"
                >
                  {microphones.map((device, index) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label || `Microphone ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {cameras.length === 0 && microphones.length === 0 && (
              <p className="text-sm text-zinc-600">No camera or microphone devices are available.</p>
            )}
          </ModalBody>
          <ModalFooter className="px-6 pb-6">
            <Button
              className="h-11 w-full rounded-full bg-[#141414] text-white"
              onPress={() => setIsSettingsOpen(false)}
            >
              Done
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={!!participantToRemove}
        onOpenChange={(open) => {
          if (!open && !moderatingParticipantId) setParticipantToRemove(undefined);
        }}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton
            onPress={() => setParticipantToRemove(undefined)}
            isDisabled={Boolean(moderatingParticipantId)}
          />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">
            Remove participant?
          </ModalHeader>
          <ModalBody className="px-6 py-2 text-sm text-zinc-600">
            {participantToRemove?.name || participantToRemove?.userId} will be removed from this meeting.
          </ModalBody>
          <ModalFooter className="flex-col gap-2 px-6 pb-6">
            <Button
              className="h-12 w-full rounded-full bg-[#D16658] font-medium text-white"
              isDisabled={!participantToRemove || Boolean(moderatingParticipantId)}
              isLoading={moderatingParticipantId === participantToRemove?.userId}
              onPress={() => {
                if (participantToRemove) void moderateParticipant(participantToRemove.userId, "remove");
              }}
            >
              Remove participant
            </Button>
            <Button
              className="h-12 w-full rounded-full bg-white text-[#141414]"
              isDisabled={Boolean(moderatingParticipantId)}
              onPress={() => setParticipantToRemove(undefined)}
            >
              Keep participant
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isLeaveDialogOpen}
        onOpenChange={setIsLeaveDialogOpen}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton
            onPress={() => setIsLeaveDialogOpen(false)}
            isDisabled={isLeaving}
            label="Stay in meeting"
          />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">
            Leave this meeting?
          </ModalHeader>
          <ModalBody className="px-6 py-2 text-sm text-zinc-600">
            You can rejoin later using the same meeting link.
          </ModalBody>
          <ModalFooter className="flex-col gap-2 px-6 pb-6">
            <Button
              className="min-h-12 w-full rounded-full bg-[#D16658] px-5 font-medium text-white"
              isDisabled={isLeaving}
              isLoading={isLeaving}
              onPress={() => leaveMeeting(false)}
            >
              Leave meeting
            </Button>
            {isOwner && !isPersonalRoom && (
              <Button
                className="min-h-12 w-full rounded-full bg-[#141414] px-5 font-medium text-white"
                isDisabled={isLeaving}
                onPress={() => leaveMeeting(true)}
              >
                End for everyone
              </Button>
            )}
            <Button
              className="min-h-12 w-full rounded-full bg-white px-5 text-[#141414]"
              isDisabled={isLeaving}
              onPress={() => setIsLeaveDialogOpen(false)}
            >
              Stay
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </section>
  );
};

export default MeetingRoom;
