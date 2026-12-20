'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, Input, Textarea } from '@heroui/react';
import { Plus } from 'lucide-react';
import MeetingModal from './MeetingModal';
import { useSession } from "next-auth/react";
import { Call, useStreamVideoClient } from '@stream-io/video-react-sdk';
import { useToast } from "@/hooks/use-toast";
import { getGuestAccessDefault } from "@/lib/guest-access";
import {
  encryptAllowedParticipants,
  generateMeetingCode,
} from "@/actions/meeting-access.actions";
import GuestAccessToggle from "./GuestAccessToggle";
import MeetingApprovalSettings from "./MeetingApprovalSettings";
import { STREAM_CALL_TYPE } from "@/lib/stream-call-type";

const MeetingTypeList = () => {
  const router = useRouter();
  const [meetingState, setMeetingState] = useState<'schedule' | 'join' | 'instant'>();
  const { data: session, status } = useSession();
  const user = session?.user;
  const client = useStreamVideoClient();
  const [values, setValues] = useState({
    dateTime: (() => {
      const start = new Date(Date.now() + 60 * 60 * 1000);
      start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
      return new Date(start.getTime() - start.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
    })(),
    description: '',
    link: '',
  });
  const [callDetails, setCallDetails] = useState<Call>();
  const [isCreating, setIsCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [allowGuests, setAllowGuests] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [allowedParticipants, setAllowedParticipants] = useState("");
  const { toast } = useToast();

  const createMeeting = async (mode: 'instant' | 'schedule') => {
    setErrorMessage('');
    if (status !== 'authenticated' || !user?.id) {
      setErrorMessage('Your sign-in session is not ready. Please sign in again.');
      return;
    }
    if (!client) {
      setErrorMessage('Connecting to video service… Please try again in a moment.');
      return;
    }
    const startsAt = mode === 'instant' ? new Date() : new Date(values.dateTime);
    if (Number.isNaN(startsAt.getTime()) || (mode === 'schedule' && startsAt <= new Date())) {
      setErrorMessage('Choose a meeting time in the future.');
      return;
    }

    setIsCreating(true);
    try {
      const id = crypto.randomUUID();
      const call = client.call(STREAM_CALL_TYPE, id);
      const description = values.description.trim() || (mode === 'instant' ? 'Instant meeting' : 'Scheduled meeting');
      const meetingCode = await generateMeetingCode();
      const allowedParticipantsEncrypted = requireApproval
        ? await encryptAllowedParticipants(allowedParticipants)
        : [];
      await call.getOrCreate({
        data: {
          members: [{ user_id: user.id, role: "host" }],
          starts_at: startsAt.toISOString(),
          custom: {
            description,
            allow_guests: allowGuests,
            meeting_code: meetingCode,
            require_approval: requireApproval,
            allowed_participants_encrypted: allowedParticipantsEncrypted,
          },
        },
      });
      setCallDetails(call);
      if (mode === 'instant') {
        const link = new URL(
          `/${meetingCode}`,
          process.env.NEXT_PUBLIC_BASE_URL || window.location.origin,
        ).toString();
        try {
          await navigator.clipboard.writeText(link);
          toast({ title: 'Meeting link copied' });
        } catch {
          toast({ title: 'Meeting created, but the link could not be copied' });
        }
        router.push(`/meeting/${meetingCode}`);
      } else {
        toast({ title: 'Meeting scheduled' });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      setErrorMessage(`Could not create meeting: ${message}`);
      toast({ title: 'Could not create meeting' });
    } finally {
      setIsCreating(false);
    }
  };

  const meetingCode =
    typeof callDetails?.state.custom?.meeting_code === "string" &&
    /^\d{9}$/.test(callDetails.state.custom.meeting_code)
      ? callDetails.state.custom.meeting_code
      : undefined;
  const meetingLink = callDetails
    ? new URL(
        meetingCode
          ? `/${meetingCode}`
          : `/meeting/${callDetails.id}?type=${encodeURIComponent(callDetails.type)}`,
        process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000',
      ).toString()
    : '';
  const openDialog = (state: 'schedule' | 'join' | 'instant') => {
    setCallDetails(undefined);
    setErrorMessage('');
    setAllowGuests(getGuestAccessDefault());
    setRequireApproval(false);
    setAllowedParticipants("");
    setMeetingState(state);
  };

  return (
    <>
      <Dropdown
        placement="bottom-end"
        classNames={{
          content: "min-w-52 rounded-2xl border border-black/5 bg-white p-2 text-[#141414] shadow-none",
        }}
      >
        <DropdownTrigger>
          <Button aria-label="New meeting" className="h-10 rounded-full bg-[#141414] px-4 text-sm font-medium text-white">
            <Plus size={16} aria-hidden="true" />
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New meeting</span>
          </Button>
        </DropdownTrigger>
        <DropdownMenu aria-label="Create or join a meeting" className="min-w-52 bg-white p-0 text-[#141414]">
          <DropdownItem key="instant" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => openDialog('instant')}>Start instant meeting</DropdownItem>
          <DropdownItem key="schedule" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => openDialog('schedule')}>Schedule a meeting</DropdownItem>
          <DropdownItem key="join" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => openDialog('join')}>Join with a link</DropdownItem>
        </DropdownMenu>
      </Dropdown>

      <MeetingModal
        isOpen={meetingState === 'schedule' && !callDetails}
        onClose={() => setMeetingState(undefined)}
        title="Schedule a meeting"
        handleClick={() => createMeeting('schedule')}
        buttonText="Schedule meeting"
        isLoading={isCreating}
      >
      {errorMessage && <p role="alert" className="text-sm text-[#A53F35]">{errorMessage}</p>}
        <div className="flex flex-col gap-2">
          <label htmlFor="meeting-description" className="text-sm font-medium">Meeting name</label>
          <Textarea
            id="meeting-description"
            minRows={2}
            placeholder="Project sync"
            value={values.description}
            onValueChange={(description) => setValues((current) => ({ ...current, description }))}
            classNames={{ inputWrapper: "rounded-2xl border border-black/10 bg-white shadow-none" }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="meeting-time" className="text-sm font-medium">Date and time</label>
          <input
            id="meeting-time"
            type="datetime-local"
            min={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)}
            value={values.dateTime}
            onChange={(event) => setValues((current) => ({ ...current, dateTime: event.target.value }))}
            className="h-12 rounded-full border border-black/10 bg-white px-4 text-sm outline-none focus:border-black/40"
          />
        </div>
        <GuestAccessToggle isEnabled={allowGuests} onChange={setAllowGuests} />
        <MeetingApprovalSettings
          id="schedule-allowed-participants"
          isRequired={requireApproval}
          onRequiredChange={setRequireApproval}
          allowedParticipants={allowedParticipants}
          onAllowedParticipantsChange={setAllowedParticipants}
        />
      </MeetingModal>

      <MeetingModal
        isOpen={meetingState === 'schedule' && !!callDetails}
        onClose={() => {
          setMeetingState(undefined);
          setCallDetails(undefined);
        }}
        title="Meeting scheduled"
        handleClick={async () => {
          try {
            await navigator.clipboard.writeText(meetingLink);
            toast({ title: 'Meeting link copied' });
          } catch {
            setErrorMessage('Could not copy the meeting link. Copy it from the address bar after opening the meeting.');
          }
        }}
        buttonText="Copy meeting link"
      >
        {errorMessage && <p role="alert" className="text-sm text-[#A53F35]">{errorMessage}</p>}
        <p className="text-sm text-zinc-600">
          {values.description.trim() || 'Scheduled meeting'} is ready. Share this link with your participants.
        </p>
        {callDetails && typeof callDetails.state.custom?.meeting_code === "string" && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3">
            <div>
              <p className="text-xs text-zinc-500">9-digit meeting code</p>
              <p className="font-mono text-lg font-semibold tracking-widest text-[#141414]">
                {callDetails.state.custom.meeting_code}
              </p>
            </div>
            <Button
              className="h-10 rounded-full bg-[#F4F4F2] px-4 text-sm text-[#141414]"
              onPress={async () => {
                try {
                  await navigator.clipboard.writeText(String(callDetails.state.custom.meeting_code));
                  toast({ title: "Meeting code copied" });
                } catch {
                  setErrorMessage("Could not copy the meeting code. Copy it from the card instead.");
                }
              }}
            >
              Copy code
            </Button>
          </div>
        )}
        <code className="break-all rounded-2xl bg-white p-3 text-xs">{meetingLink}</code>
      </MeetingModal>

      <MeetingModal
        isOpen={meetingState === 'instant'}
        onClose={() => setMeetingState(undefined)}
        title="Start an instant meeting"
        handleClick={() => createMeeting('instant')}
        buttonText="Create and join"
        isLoading={isCreating}
      >
        {errorMessage && <p role="alert" className="text-sm text-[#A53F35]">{errorMessage}</p>}
        <p className="text-sm text-zinc-600">Create a private room and join as soon as it is ready.</p>
        <GuestAccessToggle isEnabled={allowGuests} onChange={setAllowGuests} />
        <MeetingApprovalSettings
          id="instant-allowed-participants"
          isRequired={requireApproval}
          onRequiredChange={setRequireApproval}
          allowedParticipants={allowedParticipants}
          onAllowedParticipantsChange={setAllowedParticipants}
        />
      </MeetingModal>

      <MeetingModal
        isOpen={meetingState === 'join'}
        onClose={() => setMeetingState(undefined)}
        title="Join a meeting"
        handleClick={() => {
          const input = values.link.trim();
          const meetingMatch = input.match(/\/meeting\/([^/?#]+)/);
          const codeMatch = input.match(/\/(\d{9})(?:[?#]|$)/);
          const id = meetingMatch?.[1] || codeMatch?.[1] || input;
          if (!/^(?:\d{9}|[\w-]{1,128})$/.test(id)) {
            setErrorMessage('Enter a valid B.Meet invitation link or meeting ID.');
            return;
          }
          setErrorMessage('');
          let type: string | null = null;
          if (meetingMatch) {
            try {
              type = new URL(input, window.location.origin).searchParams.get("type");
            } catch {
              setErrorMessage("Enter a valid B.Meet invitation link or meeting ID.");
              return;
            }
          }
          const query = type && /^[\w-]{1,60}$/.test(type)
            ? `?type=${encodeURIComponent(type)}`
            : "";
          router.push(`/meeting/${encodeURIComponent(id)}${query}`);
        }}
        buttonText="Join meeting"
      >
        {errorMessage && <p role="alert" className="text-sm text-[#A53F35]">{errorMessage}</p>}
        <Input
          aria-label="Meeting link or ID"
          placeholder="Enter a 9-digit code or paste a meeting link"
          value={values.link}
          onValueChange={(link) => setValues((current) => ({ ...current, link }))}
          classNames={{ inputWrapper: "rounded-full border border-black/10 bg-white shadow-none" }}
        />
      </MeetingModal>
    </>
  )
}

export default MeetingTypeList