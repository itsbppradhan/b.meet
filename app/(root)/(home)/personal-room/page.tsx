"use client";

import { Button } from "@heroui/react";
import { useToast } from "@/hooks/use-toast";
import { useSession } from "next-auth/react";
import { useStreamVideoClient } from "@stream-io/video-react-sdk";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { STREAM_CALL_TYPE } from "@/lib/stream-call-type";
import { getGuestAccessDefault } from "@/lib/guest-access";
import {
  configurePersonalRoomAccess,
  getMeetingAccessSettings,
} from "@/actions/meeting-access.actions";
import { getPersonalRoomDetails } from "@/actions/settings.actions";
import GuestAccessToggle from "@/components/GuestAccessToggle";
import MeetingApprovalSettings from "@/components/MeetingApprovalSettings";

const PersonalRoom = () => {
  const { data: session } = useSession();
  const user = session?.user;
  const [meetingId, setMeetingId] = useState<string>();
  const [meetingCode, setMeetingCode] = useState<string>();
  const meetingLink = meetingCode
    ? new URL(
        `/${encodeURIComponent(meetingCode)}`,
        process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000",
      ).toString()
    : "";
  const { toast } = useToast();
  const client = useStreamVideoClient();
  const router = useRouter();
  const [isStarting, setIsStarting] = useState(false);
  const [allowGuests, setAllowGuests] = useState(false);
  const [requireApproval, setRequireApproval] = useState(false);
  const [allowedParticipants, setAllowedParticipants] = useState("");

  useEffect(() => {
    setAllowGuests(getGuestAccessDefault());
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    void getPersonalRoomDetails()
      .then(({ id, meetingCode: code }) => {
        if (active) {
          setMeetingId(id);
          setMeetingCode(code);
        }
      })
      .catch((cause) => {
        if (active) {
          toast({
            title: "Could not load your personal room",
            description: cause instanceof Error ? cause.message : "Please try again.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [toast, user?.id]);

  useEffect(() => {
    if (!client || !meetingId) return;
    let active = true;

    const loadRoomAccess = async () => {
      try {
        const { calls } = await client.queryCalls({
          filter_conditions: { id: meetingId },
          limit: 10,
        });
        const personalRoom = calls.find(
          (call) => call.id === meetingId && call.type === STREAM_CALL_TYPE,
        );
        if (!personalRoom || !active) return;

        const approvalRequired = personalRoom.state.custom.require_approval === true;
        setAllowGuests(personalRoom.state.custom.allow_guests === true);
        setRequireApproval(approvalRequired);
        if (approvalRequired) {
          const participants = await getMeetingAccessSettings(meetingId, personalRoom.type);
          if (active) setAllowedParticipants(participants.join(", "));
        }
      } catch (cause) {
        if (active) {
          toast({
            title: "Could not load personal room settings",
            description: cause instanceof Error ? cause.message : "Please try again.",
          });
        }
      }
    };

    void loadRoomAccess();
    return () => {
      active = false;
    };
  }, [client, meetingId, toast]);

  const startRoom = async () => {
    if (!client || !user?.id || !meetingId || !meetingCode) {
      toast({ title: "Personal room is not ready yet" });
      return;
    }

    setIsStarting(true);
    try {
      const call = client.call(STREAM_CALL_TYPE, meetingId);
      const startsAt = new Date().toISOString();
      const description = `${user.name || "My"} personal room`;
      await call.getOrCreate({
        data: {
          members: [{ user_id: user.id, role: "host" }],
          starts_at: startsAt,
          custom: {
            description,
            is_personal_room: true,
            personal_room_owner_id: user.id,
            meeting_code: meetingCode,
            allow_guests: allowGuests,
            require_approval: requireApproval,
            allowed_participants_encrypted: [],
          },
        },
      });
      await configurePersonalRoomAccess(meetingId, allowGuests, requireApproval, allowedParticipants);
      router.push(`/meeting/${encodeURIComponent(meetingCode)}`);
    } catch (cause) {
      toast({
        title: "Could not start your personal room",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
      setIsStarting(false);
    }
  };

  const copyInvitation = async () => {
    try {
      await navigator.clipboard.writeText(meetingLink);
      toast({ title: "Personal room link copied" });
    } catch {
      toast({ title: "Could not copy the invitation link" });
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
      <header>
        <p className="text-sm text-zinc-500">Always available</p>
        <h1 className="mt-1 text-3xl font-medium tracking-tight text-[#141414] sm:text-4xl">
          Personal Room
        </h1>
      </header>
      <div className="rounded-[28px] bg-white p-5 sm:p-7">
        <p className="text-sm text-zinc-500">Room name</p>
        <p className="mt-1 text-lg font-medium text-[#141414]">{user?.name || "Your"} meeting room</p>
        <div className="mt-5 border-t border-black/5 pt-4">
          <p className="text-sm text-zinc-500">Meeting number</p>
          <p className="mt-1 font-mono text-lg font-semibold tracking-widest text-[#141414]">
            {meetingCode || "Loading…"}
          </p>
        </div>
        <div className="mt-5 border-t border-black/5 pt-4">
          <p className="text-sm text-zinc-500">Meeting ID</p>
          <p className="mt-1 break-all font-mono text-sm text-[#141414]">{meetingId || "Loading…"}</p>
        </div>
        <div className="mt-5 border-t border-black/5 pt-4">
          <p className="text-sm text-zinc-500">Invitation link</p>
          <p className="mt-1 break-all text-sm text-[#141414]">{meetingLink || "Loading…"}</p>
        </div>
      </div>
      <div className="space-y-3 rounded-[28px] bg-[#DCE5E1] p-5 sm:p-6">
        <h2 className="text-lg font-medium">Room access</h2>
        <GuestAccessToggle isEnabled={allowGuests} onChange={setAllowGuests} />
        <MeetingApprovalSettings
          id="personal-room-allowed-participants"
          isRequired={requireApproval}
          onRequiredChange={setRequireApproval}
          allowedParticipants={allowedParticipants}
          onAllowedParticipantsChange={setAllowedParticipants}
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          className="h-12 rounded-full bg-[#141414] px-6 font-medium text-white"
          isLoading={isStarting}
          isDisabled={!meetingId || !meetingCode || isStarting}
          onPress={startRoom}
        >
          Start personal meeting
        </Button>
        <Button
          className="h-12 rounded-full bg-white px-6 text-[#141414]"
          isDisabled={!meetingLink}
          onPress={copyInvitation}
        >
          Copy invitation
        </Button>
      </div>
    </section>
  );
};

export default PersonalRoom;
