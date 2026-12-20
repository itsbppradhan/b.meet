"use client";

import { deleteMeetingRecording } from "@/actions/recording.actions";
import { useGetCalls } from "@/hooks/useGetCalls";
import { useToast } from "@/hooks/use-toast";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { Call, CallRecording } from "@stream-io/video-react-sdk";
import { useEffect, useState } from "react";
import MeetingCard from "./MeetingCard";
import Loader from "./Loader";
import ModalCloseButton from "@/components/ui/ModalCloseButton";

type CallListType = "ended" | "upcoming" | "recordings" | "ongoing" | "canceled";
type RecordingItem = CallRecording & { callId: string; callType: string; callTitle: string };

const getCallTitle = (call: Call) => {
  const description = call.state.custom?.description;
  return typeof description === "string" && description.trim() ? description : "Meeting";
};

const formatRecordingDate = (date: string) => {
  const value = new Date(date);
  return Number.isNaN(value.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(value);
};

const CallList = ({ type }: { type: CallListType }) => {
  const { endedCalls, upcomingCalls, ongoingCalls, canceledCalls, callRecordings, isLoading, error } =
    useGetCalls(type === "recordings");
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [isLoadingRecordings, setIsLoadingRecordings] = useState(type === "recordings");
  const [recordingError, setRecordingError] = useState("");
  const [selectedRecording, setSelectedRecording] = useState<RecordingItem>();
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (type !== "recordings" || isLoading) return;
    let active = true;
    setIsLoadingRecordings(true);
    setRecordingError("");

    void Promise.all(
      callRecordings.map(async (call) => {
        const { recordings: callRecordings } = await call.queryRecordings();
        return callRecordings.map((recording) => ({
          ...recording,
          callId: call.id,
          callType: call.type,
          callTitle: getCallTitle(call),
        }));
      }),
    )
      .then((results) => {
        if (active) setRecordings(results.flat());
      })
      .catch((cause: unknown) => {
        if (active) {
          setRecordingError(cause instanceof Error ? cause.message : "Could not load recordings.");
        }
      })
      .finally(() => {
        if (active) setIsLoadingRecordings(false);
      });

    return () => {
      active = false;
    };
  }, [type, isLoading, callRecordings]);

  const deleteRecording = async () => {
    if (!selectedRecording || isDeleting) return;
    setIsDeleting(true);
    try {
      const result = await deleteMeetingRecording(
        selectedRecording.callId,
        selectedRecording.callType,
        selectedRecording.filename,
        selectedRecording.url,
        selectedRecording.start_time,
      );
      if (!result.ok) {
        toast({ title: "Could not delete recording", description: result.message });
        return;
      }
      setRecordings((current) =>
        current.filter(
          (recording) =>
            recording.callId !== selectedRecording.callId ||
            recording.filename !== selectedRecording.filename ||
            recording.start_time !== selectedRecording.start_time,
        ),
      );
      toast({ title: "Recording deleted" });
      setSelectedRecording(undefined);
    } catch (cause) {
      toast({
        title: "Could not delete recording",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) return <Loader />;
  if (error) {
    return (
      <p role="alert" className="rounded-2xl bg-[#D16658]/10 p-4 text-sm text-[#A53F35]">
        Could not load meetings: {error}
      </p>
    );
  }

  if (type === "recordings") {
    if (isLoadingRecordings) return <Loader />;
    if (recordingError) {
      return (
        <p role="alert" className="rounded-2xl bg-[#D16658]/10 p-4 text-sm text-[#A53F35]">
          Could not load recordings: {recordingError}
        </p>
      );
    }

    return (
      <>
        {recordings.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {recordings.map((recording) => (
              <MeetingCard
                key={`${recording.callId}-${recording.filename}-${recording.start_time}`}
                title={recording.filename.replace(/\.[^.]+$/, "")}
                date={formatRecordingDate(recording.start_time)}
                meetingId={recording.callId}
                roomSubtitle={recording.callTitle}
                variant="sage"
                buttonText="Play recording"
                showCopyLink={false}
                actions={[
                  {
                    key: "delete",
                    label: "Delete recording",
                    color: "danger",
                    onPress: () => setSelectedRecording(recording),
                  },
                ]}
                handleClick={() => window.location.assign(recording.url)}
                link={recording.url}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-3xl bg-white p-6 text-sm text-zinc-500">No recordings</p>
        )}

        <Modal
          isOpen={!!selectedRecording}
          onOpenChange={(open) => {
            if (!open) setSelectedRecording(undefined);
          }}
          placement="center"
          backdrop="blur"
          hideCloseButton
          classNames={{ backdrop: "bg-black/40", base: "relative rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
        >
          <ModalContent className="relative">
            <ModalCloseButton
              onPress={() => setSelectedRecording(undefined)}
              isDisabled={isDeleting}
            />
            <ModalHeader className="px-6 pt-14 text-xl font-semibold">Delete this recording?</ModalHeader>
            <ModalBody className="break-all px-6 py-2 text-sm text-zinc-600">
              {selectedRecording?.filename}
            </ModalBody>
            <ModalFooter className="flex flex-col gap-2 px-6 pb-6">
              <Button
                className="h-12 w-full rounded-full bg-[#D16658] font-medium text-white"
                isDisabled={isDeleting}
                isLoading={isDeleting}
                onPress={deleteRecording}
              >
                Delete recording
              </Button>
              <Button
                className="h-12 w-full rounded-full bg-white text-[#141414]"
                isDisabled={isDeleting}
                onPress={() => setSelectedRecording(undefined)}
              >
                Keep recording
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </>
    );
  }

  const callsByType: Record<Exclude<CallListType, "recordings">, Call[]> = {
    ended: endedCalls,
    upcoming: upcomingCalls,
    ongoing: ongoingCalls,
    canceled: canceledCalls,
  };
  const calls = callsByType[type];
  const emptyLabel: Record<Exclude<CallListType, "recordings">, string> = {
    ended: "No previous meetings",
    upcoming: "No upcoming meetings",
    ongoing: "No ongoing meetings",
    canceled: "No canceled meetings",
  };

  return calls.length ? (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {calls.map((call, index) => (
        <MeetingCard
          key={call.id}
          title={getCallTitle(call)}
          date={call.state.startsAt ? formatRecordingDate(call.state.startsAt.toISOString()) : "Date unavailable"}
          meetingId={call.id}
          meetingCode={
            typeof call.state.custom?.meeting_code === "string"
              ? call.state.custom.meeting_code
              : undefined
          }
          roomSubtitle={`${call.state.createdBy?.name || "Anshu"}'s Meeting Room`}
          variant={(["sage", "light", "dark"] as const)[index % 3]}
          isPreviousMeeting={type === "ended" || type === "canceled"}
          showCopyLink={call.type !== "default"}
          handleClick={() => window.location.assign(`/meeting/${call.id}?type=${encodeURIComponent(call.type)}`)}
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
    <p className="rounded-3xl bg-white p-6 text-sm text-zinc-500">{emptyLabel[type]}</p>
  );
};

export default CallList;
