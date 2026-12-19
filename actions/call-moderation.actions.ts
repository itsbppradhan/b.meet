"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk";
import { assertSupportedStreamCallType } from "@/lib/stream-call-type";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

const getOwnedCall = async (callId: string, callType: string) => {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to manage meeting participants.");
  if (!/^[\w-]{1,128}$/.test(callId)) throw new Error("Invalid meeting ID.");
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");
  assertSupportedStreamCallType(callType);
  if (!apiKey || !apiSecret) throw new Error("Stream participant management is not configured.");

  const call = new StreamClient(apiKey, apiSecret).video.call(callType, callId);
  const { call: callData } = await call.get();
  if (callData.created_by.id !== session.user.id) {
    throw new Error("Only the meeting owner can manage participants.");
  }
  return { call, userId: session.user.id };
};

const validateParticipantId = (participantId: string, ownerId: string) => {
  if (!/^[\w-]{1,128}$/.test(participantId) || participantId === ownerId) {
    throw new Error("Invalid participant.");
  }
};

export async function muteMeetingParticipant(
  callId: string,
  callType: string,
  participantId: string,
) {
  const { call, userId } = await getOwnedCall(callId, callType);
  validateParticipantId(participantId, userId);
  await call.muteUsers({
    user_ids: [participantId],
    audio: true,
    muted_by_id: userId,
  });
}

export async function muteMeetingParticipants(
  callId: string,
  callType: string,
  participantIds: string[],
) {
  const { call, userId } = await getOwnedCall(callId, callType);
  if (!Array.isArray(participantIds) || participantIds.length > 100) {
    throw new Error("Invalid participant list.");
  }
  const uniqueParticipantIds = Array.from(new Set(participantIds));
  for (const participantId of uniqueParticipantIds) {
    validateParticipantId(participantId, userId);
  }
  if (uniqueParticipantIds.length === 0) return;
  await call.muteUsers({
    user_ids: uniqueParticipantIds,
    audio: true,
    muted_by_id: userId,
  });
}

export async function removeMeetingParticipant(
  callId: string,
  callType: string,
  participantId: string,
) {
  const { call, userId } = await getOwnedCall(callId, callType);
  validateParticipantId(participantId, userId);
  await call.kickUser({
    user_id: participantId,
    kicked_by_id: userId,
  });
  await call.updateCallMembers({ remove_members: [participantId] });
}
