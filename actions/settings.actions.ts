"use server";

import { getServerSession } from "next-auth";
import { randomUUID } from "node:crypto";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk";
import { STREAM_CALL_TYPE } from "@/lib/stream-call-type";
import { truncateMeetingChat } from "@/lib/meeting-chat";
import { generateMeetingCode } from "@/actions/meeting-access.actions";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;
const personalRoomIdKey = "personal_room_id";
const personalRoomMeetingCodeKey = "personal_room_meeting_code";
const pendingRevocationsKey = "personal_room_pending_revocations";

const getClient = () => {
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");
  return new StreamClient(apiKey, apiSecret);
};

const getSignedInUser = async () => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to manage your settings.");
  return session.user;
};

const getUserProfile = async (client: StreamClient, userId: string) => {
  const { users } = await client.queryUsers({
    payload: { filter_conditions: { id: userId }, limit: 1 },
  });
  const profile = users[0];
  const storedRoomId = profile?.custom?.[personalRoomIdKey];
  const hasPersonalRoomId =
    typeof storedRoomId === "string" && /^[\w-]{1,128}$/.test(storedRoomId);
  return {
    custom: (profile?.custom ?? {}) as Record<string, unknown>,
    personalRoomId: hasPersonalRoomId ? storedRoomId : userId,
    hasPersonalRoomId,
  };
};

const getCurrentPersonalRoomId = async (client: StreamClient, userId: string) => {
  const profile = await getUserProfile(client, userId);
  if (profile.hasPersonalRoomId) return profile.personalRoomId;

  const { calls } = await client.video.queryCalls({
    filter_conditions: {
      created_by_user_id: userId,
      "custom.personal_room_owner_id": userId,
      "custom.is_personal_room": true,
    },
    sort: [{ field: "created_at", direction: -1 }],
    limit: 100,
  });
  const currentRoom = calls.find(
    ({ call }) => call.type === STREAM_CALL_TYPE && !call.ended_at,
  )?.call;
  if (!currentRoom) return userId;

  await client.updateUsersPartial({
    users: [{
      id: userId,
      set: { [`custom.${personalRoomIdKey}`]: currentRoom.id },
    }],
  });
  return currentRoom.id;
};

export async function getPersonalRoomDetails() {
  const user = await getSignedInUser();
  const client = getClient();
  const roomId = await getCurrentPersonalRoomId(client, user.id);
  const { calls } = await client.video.queryCalls({
    filter_conditions: { id: roomId },
    limit: 10,
  });
  const room = calls.find(
    ({ call }) => call.id === roomId && call.type === STREAM_CALL_TYPE,
  )?.call;
  if (room && room.created_by?.id !== user.id) {
    throw new Error("A personal room could not be verified as yours.");
  }

  const { custom } = await getUserProfile(client, user.id);
  const storedCode = custom[personalRoomMeetingCodeKey];
  const meetingCode =
    typeof room?.custom.meeting_code === "string" && /^\d{9}$/.test(room.custom.meeting_code)
      ? room.custom.meeting_code
      : typeof storedCode === "string" && /^\d{9}$/.test(storedCode)
        ? storedCode
        : await generateMeetingCode();

  if (room && room.custom.meeting_code !== meetingCode) {
    await client.video.call(room.type, room.id).update({
      custom: { ...room.custom, meeting_code: meetingCode },
    });
  }
  if (storedCode !== meetingCode) {
    await client.updateUsersPartial({
      users: [{
        id: user.id,
        set: { [`custom.${personalRoomMeetingCodeKey}`]: meetingCode },
      }],
    });
  }

  return { id: roomId, meetingCode };
}

const revokePersonalRoom = async (client: StreamClient, roomId: string, userId: string) => {
  const { calls } = await client.video.queryCalls({
    filter_conditions: { id: roomId },
    limit: 10,
  });
  const room = calls.find(({ call }) => call.type === STREAM_CALL_TYPE)?.call;
  if (!room) return;
  if (room.created_by?.id !== userId) {
    throw new Error("A personal room could not be verified as yours.");
  }

  const call = client.video.call(room.type, room.id);
  if (!room.ended_at) await call.end();
  await call.delete({ hard: true });
};

export async function regeneratePersonalRoomLink() {
  const user = await getSignedInUser();
  const client = getClient();
  const { custom } = await getUserProfile(client, user.id);
  const personalRoomId = await getCurrentPersonalRoomId(client, user.id);
  const pendingRevocations = Array.isArray(custom[pendingRevocationsKey])
    ? custom[pendingRevocationsKey].filter(
        (id): id is string => typeof id === "string" && /^[\w-]{1,128}$/.test(id),
      )
    : [];
  const roomIdsToRevoke = Array.from(new Set([personalRoomId, ...pendingRevocations]));
  const newRoomId = randomUUID();
  const meetingCode = await generateMeetingCode();

  await client.updateUsersPartial({
    users: [{
      id: user.id,
      set: {
        [`custom.${personalRoomIdKey}`]: newRoomId,
        [`custom.${personalRoomMeetingCodeKey}`]: meetingCode,
        [`custom.${pendingRevocationsKey}`]: roomIdsToRevoke,
      },
    }],
  });

  try {
    for (const roomId of roomIdsToRevoke) {
      await revokePersonalRoom(client, roomId, user.id);
    }
    await client.updateUsersPartial({
      users: [{
        id: user.id,
        set: { [`custom.${personalRoomIdKey}`]: newRoomId },
        unset: [`custom.${pendingRevocationsKey}`],
      }],
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : "Please try again.";
    throw new Error(`Your new room link is ready, but the previous link may still work: ${detail}`);
  }

  return newRoomId;
}

export async function deleteAllMeetings(deleteRecordings: boolean) {
  const user = await getSignedInUser();
  if (typeof deleteRecordings !== "boolean") throw new Error("Invalid recording deletion option.");

  const client = getClient();
  const { custom, personalRoomId } = await getUserProfile(client, user.id);
  const pendingRevocations = Array.isArray(custom[pendingRevocationsKey])
    ? custom[pendingRevocationsKey].filter(
        (id): id is string => typeof id === "string" && /^[\w-]{1,128}$/.test(id),
      )
    : [];
  const personalRoomIds = new Set([user.id, personalRoomId, ...pendingRevocations]);
  const calls = [];
  let next: string | undefined;

  do {
    const page = await client.video.queryCalls({
      filter_conditions: { created_by_user_id: user.id },
      limit: 100,
      ...(next ? { next } : {}),
    });
    calls.push(...page.calls);
    if (page.next && page.next === next) throw new Error("Meeting cleanup pagination did not advance.");
    next = page.next;
  } while (next);

  const meetings = calls.filter(({ call }) =>
    !personalRoomIds.has(call.id) &&
    call.custom?.personal_room_owner_id !== user.id &&
    call.custom?.is_personal_room !== true &&
    call.created_by?.id === user.id,
  );
  let deletedMeetings = 0;

  for (const meeting of meetings) {
    const call = client.video.call(meeting.call.type, meeting.call.id);
    try {
      const { call: callData } = await call.get();
      if (callData.created_by.id !== user.id) {
        throw new Error("Only meetings you own can be deleted.");
      }
      if (!callData.ended_at) await call.end();
      await truncateMeetingChat(client, meeting.call.id, meeting.call.type);
      if (deleteRecordings) {
        await call.delete({ hard: true });
      } else {
        await call.update({
          custom: {
            ...callData.custom,
            meeting_deleted_by_owner: true,
          },
        });
      }
      deletedMeetings += 1;
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "Please try again.";
      throw new Error(
        `Cleanup stopped after deleting ${deletedMeetings} meetings. ${detail}`,
      );
    }
  }

  return { deletedMeetings, recordingsDeleted: deleteRecordings };
}
