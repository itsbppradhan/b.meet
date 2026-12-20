'use client';

import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { Call } from "@stream-io/video-react-sdk";
import { ArrowUpRight, Clock3 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { useGetCalls } from "@/hooks/useGetCalls";
import { useToast } from "@/hooks/use-toast";
import Loader from "./Loader";
import MeetingCard from "./MeetingCard";
import MeetingModal from "./MeetingModal";
import GuestAccessToggle from "./GuestAccessToggle";
import MeetingApprovalSettings from "./MeetingApprovalSettings";
import ModalCloseButton from "@/components/ui/ModalCloseButton";
import {
  encryptAllowedParticipants,
  getMeetingAccessSettings,
} from "@/actions/meeting-access.actions";

const filters = [
  { label: "On Going", type: "ongoing" },
  { label: "Upcoming", type: "upcoming" },
  { label: "Ended", type: "ended" },
  { label: "Canceled", type: "canceled" },
] as const;

type MeetingFilter = (typeof filters)[number]["type"];

const getTitle = (call: Call) => {
  const title = call.state.custom?.description;
  return typeof title === "string" && title.trim() ? title : "Meeting";
};

const getDate = (call: Call) => {
  const date = call.state.startsAt;
  return date
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date)
    : "Date unavailable";
};

const getCountdown = (date: Date) => {
  const minutes = Math.max(0, Math.ceil((date.getTime() - Date.now()) / 60_000));
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `Starts in ${hours}h ${remainingMinutes}m` : `Starts in ${hours}h`;
};

const ScheduleDashboard = () => {
  const [filter, setFilter] = useState<MeetingFilter>("upcoming");
  const [editingCall, setEditingCall] = useState<Call>();
  const [cancelingCall, setCancelingCall] = useState<Call>();
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingDateTime, setMeetingDateTime] = useState("");
  const [allowGuests, setAllowGuests] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [allowedParticipants, setAllowedParticipants] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { data: session } = useSession();
  const router = useRouter();
  const { toast } = useToast();
  const {
    endedCalls,
    upcomingCalls,
    ongoingCalls,
    canceledCalls,
    isLoading,
    error,
    reloadCalls,
  } = useGetCalls();

  const callsByFilter: Record<MeetingFilter, Call[]> = {
    ongoing: ongoingCalls,
    upcoming: upcomingCalls,
    ended: endedCalls,
    canceled: canceledCalls,
  };
  const visibleCalls = callsByFilter[filter];
  const nextCall = upcomingCalls.reduce<Call | undefined>((soonest, call) => {
    const startsAt = call.state.startsAt;
    if (!startsAt) return soonest;
    return !soonest || startsAt < (soonest.state.startsAt ?? startsAt) ? call : soonest;
  }, undefined);
  const firstName = session?.user?.name?.trim().split(/\s+/)[0] || "Welcome";

  const openEdit = async (call: Call) => {
    const startsAt = call.state.startsAt;
    if (!startsAt) return;
    try {
      const invitations = await getMeetingAccessSettings(call.id, call.type);
      setMeetingTitle(getTitle(call));
      setMeetingDateTime(new Date(startsAt.getTime() - startsAt.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
      setAllowGuests(call.state.custom?.allow_guests === true);
      setRequireApproval(call.state.custom?.require_approval === true);
      setAllowedParticipants(invitations.join(", "));
      setEditingCall(call);
    } catch (cause) {
      toast({
        title: "Could not load meeting access settings",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    }
  };

  const saveMeeting = async () => {
    if (!editingCall) return;
    const startsAt = new Date(meetingDateTime);
    if (!meetingTitle.trim()) {
      toast({ title: "Add a meeting name" });
      return;
    }
    if (Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
      toast({ title: "Choose a future meeting time" });
      return;
    }

    setIsSaving(true);
    try {
      const allowedParticipantsEncrypted = await encryptAllowedParticipants(allowedParticipants);
      await editingCall.update({
        starts_at: startsAt.toISOString(),
        custom: {
          ...editingCall.state.custom,
          description: meetingTitle.trim(),
          allow_guests: allowGuests,
          require_approval: requireApproval,
          allowed_participants_encrypted: allowedParticipantsEncrypted,
        },
      });
      await reloadCalls();
      toast({ title: "Meeting updated" });
      setEditingCall(undefined);
    } catch (cause) {
      toast({
        title: "Could not update meeting",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const cancelMeeting = async () => {
    if (!cancelingCall) return;
    setIsSaving(true);
    try {
      await cancelingCall.endCall();
      await reloadCalls();
      toast({ title: "Meeting canceled" });
      setCancelingCall(undefined);
    } catch (cause) {
      toast({
        title: "Could not cancel meeting",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 pb-32 sm:gap-6">
      <Button
        isDisabled={!nextCall}
        className="hidden h-12 w-full min-w-0 items-center justify-start gap-3 rounded-full border border-black/5 bg-white px-4 text-left sm:flex"
        onPress={() => nextCall && router.push(`/meeting/${nextCall.id}?type=${encodeURIComponent(nextCall.type)}`)}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4F4F2] text-zinc-700">
          <Clock3 size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-[#141414]">
            {nextCall ? getTitle(nextCall) : "No upcoming meetings"}
          </span>
          <span className="block truncate text-[11px] text-zinc-500">
            {nextCall?.state.startsAt ? getCountdown(nextCall.state.startsAt) : "Your schedule is clear"}
          </span>
        </span>
      </Button>

      <header className="pt-1">
        <p className="text-sm text-zinc-500">{firstName}</p>
        <h1 className="mt-1 text-[34px] font-medium leading-tight tracking-[-0.055em] sm:text-[42px]">
          Meeting Schedule
        </h1>
      </header>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Meeting status">
        {filters.map(({ label, type }) => (
          <Button
            key={type}
            role="tab"
            aria-selected={filter === type}
            className={`h-10 shrink-0 rounded-full px-5 text-xs ${
              filter === type ? "bg-[#141414] text-white" : "bg-white text-zinc-600"
            }`}
            onPress={() => setFilter(type)}
          >
            {label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Loader />
      ) : error ? (
        <p role="alert" className="rounded-2xl bg-[#D16658]/10 p-4 text-sm text-[#A53F35]">
          Could not load meetings: {error}
        </p>
      ) : visibleCalls.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {visibleCalls.map((call, index) => (
            <MeetingCard
              key={call.id}
              title={getTitle(call)}
              date={getDate(call)}
              meetingId={call.id}
              meetingCode={
                typeof call.state.custom?.meeting_code === "string"
                  ? call.state.custom.meeting_code
                  : undefined
              }
              roomSubtitle={`${call.state.createdBy?.name || firstName}'s Meeting Room`}
              highlight={
                filter === "upcoming" && call.state.startsAt &&
                call.state.startsAt.getTime() - Date.now() <= 60 * 60 * 1000
                  ? getCountdown(call.state.startsAt)
                  : undefined
              }
              variant={(["sage", "light", "dark"] as const)[index % 3]}
              isPreviousMeeting={filter === "ended" || filter === "canceled"}
              actions={
                filter === "upcoming" && call.state.createdBy?.id === session?.user?.id
                  ? [
                      { key: "edit", label: "Edit meeting", onPress: () => openEdit(call) },
                      { key: "cancel", label: "Cancel meeting", color: "danger" as const, onPress: () => setCancelingCall(call) },
                    ]
                  : []
              }
              handleClick={() => router.push(`/meeting/${call.id}?type=${encodeURIComponent(call.type)}`)}
              link={`${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}${
                typeof call.state.custom?.meeting_code === "string" &&
                /^\d{9}$/.test(call.state.custom.meeting_code)
                  ? `/${call.state.custom.meeting_code}`
                  : `/meeting/${call.id}?type=${encodeURIComponent(call.type)}`
              }`}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-3xl bg-white p-5 text-sm text-zinc-500">
          {filter === "upcoming" ? "No upcoming meetings" : `No ${filter} meetings`}
        </p>
      )}

      <Link
        href="/personal-room"
        className="group fixed inset-x-4 bottom-4 z-20 flex min-h-20 items-center justify-between gap-4 rounded-[28px] bg-[#141414] p-4 text-white transition-transform hover:scale-[1.01] sm:left-1/2 sm:right-auto sm:w-[calc(100%-3rem)] sm:max-w-[1180px] sm:-translate-x-1/2 sm:min-h-28 sm:p-6"
      >
        <span>
          <span className="block text-lg font-medium tracking-tight">Personal Room</span>
          <span className="mt-1 block text-sm text-white/55">Your always-available meeting space</span>
        </span>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#141414] transition-transform group-hover:translate-x-0.5">
          <ArrowUpRight size={18} aria-hidden="true" />
        </span>
      </Link>

      <MeetingModal
        isOpen={!!editingCall}
        onClose={() => setEditingCall(undefined)}
        title="Edit meeting"
        handleClick={saveMeeting}
        buttonText="Save changes"
        isLoading={isSaving}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="edit-meeting-title" className="text-sm font-medium">Meeting name</label>
          <Input
            id="edit-meeting-title"
            value={meetingTitle}
            onValueChange={setMeetingTitle}
            classNames={{ inputWrapper: "rounded-full border border-black/10 bg-white shadow-none" }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="edit-meeting-time" className="text-sm font-medium">Date and time</label>
          <input
            id="edit-meeting-time"
            type="datetime-local"
            value={meetingDateTime}
            onChange={(event) => setMeetingDateTime(event.target.value)}
            className="h-12 rounded-full border border-black/10 bg-white px-4 text-sm outline-none focus:border-black/40"
          />
        </div>
        <GuestAccessToggle isEnabled={allowGuests} onChange={setAllowGuests} />
        <MeetingApprovalSettings
          id="edit-allowed-participants"
          isRequired={requireApproval}
          onRequiredChange={setRequireApproval}
          allowedParticipants={allowedParticipants}
          onAllowedParticipantsChange={setAllowedParticipants}
        />
      </MeetingModal>

      <Modal
        isOpen={!!cancelingCall}
        onOpenChange={(open) => {
          if (!open) setCancelingCall(undefined);
        }}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "relative rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton
            onPress={() => setCancelingCall(undefined)}
            isDisabled={isSaving}
          />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">
            Cancel this meeting?
          </ModalHeader>
          <ModalBody className="px-6 py-2 text-sm text-zinc-600">
            {cancelingCall ? getTitle(cancelingCall) : "This meeting"} will no longer be joinable.
          </ModalBody>
          <ModalFooter className="flex flex-col gap-2 px-6 pb-6">
            <Button
              className="h-12 w-full rounded-full bg-[#D16658] font-medium text-white"
              isDisabled={isSaving}
              isLoading={isSaving}
              onPress={cancelMeeting}
            >
              Cancel meeting
            </Button>
            <Button
              className="h-12 w-full rounded-full bg-white text-[#141414]"
              isDisabled={isSaving}
              onPress={() => setCancelingCall(undefined)}
            >
              Keep meeting
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </section>
  );
};

export default ScheduleDashboard;
