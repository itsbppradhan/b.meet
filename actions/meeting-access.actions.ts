"use server";

import { getServerSession } from "next-auth";
import { randomInt, randomUUID } from "node:crypto";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk";
import { isValidGuestProof } from "@/lib/guest-session";
import { addStreamCallMember } from "@/lib/stream-call-members";
import { assertSupportedStreamCallType, STREAM_CALL_TYPE } from "@/lib/stream-call-type";
import {
  decryptMeetingInvitations,
  encryptMeetingInvitations,
  parseMeetingInvitations,
} from "@/lib/meeting-invitations";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;
const requestPrefix = "join_request_";

type AdmissionStatus = "pending" | "approved" | "rejected";
type AdmissionRecord = {
  kind: "member" | "guest";
  status: AdmissionStatus;
  user_id: string;
  name: string;
  username?: string;
  requested_at: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isAdmissionRecord = (value: unknown): value is AdmissionRecord =>
  isRecord(value) &&
  (value.kind === "member" || value.kind === "guest") &&
  (value.status === "pending" || value.status === "approved" || value.status === "rejected") &&
  typeof value.user_id === "string" &&
  typeof value.name === "string" &&
  typeof value.requested_at === "string";

const getClient = () => {
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");
  return new StreamClient(apiKey, apiSecret);
};

const validateCallId = (callId: string) => {
  if (!/^[\w-]{1,128}$/.test(callId)) throw new Error("Invalid meeting ID.");
};

const validateCallType = (callType: string) => {
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");
  assertSupportedStreamCallType(callType);
};

const getRequest = (custom: Record<string, unknown>, requestId: string) => {
  if (!/^[\da-f]{32}$/.test(requestId)) throw new Error("Invalid approval request.");
  const record = custom[`${requestPrefix}${requestId}`];
  if (!isAdmissionRecord(record)) throw new Error("This approval request is no longer available.");
  return record;
};

const updateRequest = async (
  call: ReturnType<StreamClient["video"]["call"]>,
  custom: Record<string, unknown>,
  requestId: string,
  record: AdmissionRecord,
  status: AdmissionStatus,
) => {
  await call.update({
    custom: {
      ...custom,
      [`${requestPrefix}${requestId}`]: { ...record, status },
    },
  });
};

export async function encryptAllowedParticipants(value: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to update meeting access.");
  return encryptMeetingInvitations(parseMeetingInvitations(value));
}

export async function configurePersonalRoomAccess(
  roomId: string,
  allowGuests: boolean,
  requireApproval: boolean,
  allowedParticipants: string,
) {
  const session = await getServerSession(authOptions);
  const user = session?.user;
  if (!user?.id) throw new Error("Sign in to update your personal room.");
  validateCallId(roomId);
  if (typeof allowGuests !== "boolean" || typeof requireApproval !== "boolean") {
    throw new Error("Invalid personal room settings.");
  }

  const call = getClient().video.call(STREAM_CALL_TYPE, roomId);
  const { call: data } = await call.get();
  if (data.created_by.id !== user.id) {
    throw new Error("Only the personal room owner can update its access settings.");
  }
  const allowedParticipantsEncrypted = requireApproval
    ? encryptMeetingInvitations(parseMeetingInvitations(allowedParticipants))
    : [];
  await call.update({
    custom: {
      ...data.custom,
      allow_guests: allowGuests,
      require_approval: requireApproval,
      allowed_participants_encrypted: allowedParticipantsEncrypted,
    },
  });
  await call.updateCallMembers({
    update_members: [{ user_id: user.id, role: "host" }],
  });
}

export async function getMeetingAccessSettings(callId: string, callType: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to view meeting access settings.");
  validateCallId(callId);
  validateCallType(callType);

  const { call } = await getClient().video.call(callType, callId).get();
  if (call.created_by.id !== session.user.id) {
    throw new Error("Only the meeting owner can edit its access settings.");
  }
  return decryptMeetingInvitations(call.custom.allowed_participants_encrypted);
}

export async function generateMeetingCode() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to create a meeting code.");

  const client = getClient();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = String(randomInt(100_000_000, 1_000_000_000));
    const { calls } = await client.video.queryCalls({
      filter_conditions: { "custom.meeting_code": code },
      limit: 1,
    });
    if (calls.length === 0) return code;
  }
  throw new Error("Could not allocate a unique meeting code. Please try again.");
}

export async function resolveMeetingCode(code: string) {
  if (!/^\d{9}$/.test(code)) {
    return { ok: false as const, message: "Enter a valid 9-digit meeting code." };
  }
  const { calls } = await getClient().video.queryCalls({
    filter_conditions: { "custom.meeting_code": code },
    limit: 2,
  });
  const supportedCalls = calls.filter(
    ({ call }) => call.type !== "default" && call.custom?.meeting_deleted_by_owner !== true,
  );
  if (supportedCalls.length !== 1) {
    return {
      ok: false as const,
      message: supportedCalls.length > 1
        ? "This meeting code is ambiguous. Ask the host for a link."
        : "No supported meeting uses this code.",
    };
  }
  return {
    ok: true as const,
    id: supportedCalls[0].call.id,
    callType: supportedCalls[0].call.type,
  };
}

const isCurrentPersonalRoomLink = async (
  client: StreamClient,
  callId: string,
  ownerId: string,
) => {
  const { users } = await client.queryUsers({
    payload: { filter_conditions: { id: ownerId }, limit: 1 },
  });
  const roomId = users[0]?.custom?.personal_room_id;
  return (typeof roomId === "string" && /^[\w-]{1,128}$/.test(roomId) ? roomId : ownerId) === callId;
};

export async function resolveMeetingCallType(
  callId: string,
  callTypeHint?: string,
  isPersonalRoomLink = false,
) {
  validateCallId(callId);
  const client = getClient();
  if (callTypeHint) {
    if (callTypeHint === "default") {
      return { ok: false as const, message: "This meeting uses the disabled default call type. Create a new meeting." };
    }
    validateCallType(callTypeHint);
    try {
      const { call } = await client.video.call(callTypeHint, callId).get();
      if (call.custom?.meeting_deleted_by_owner === true) {
        return { ok: false as const, message: "This meeting has been deleted." };
      }
      if (
        (isPersonalRoomLink ||
          call.id === call.created_by.id ||
          call.custom?.is_personal_room === true) &&
        !(await isCurrentPersonalRoomLink(client, callId, call.created_by.id))
      ) {
        return { ok: false as const, message: "This Personal Room link has been replaced." };
      }
      return { ok: true as const, callType: call.type };
    } catch (cause) {
      return {
        ok: false as const,
        message: cause instanceof Error ? cause.message : "Could not resolve this meeting link.",
      };
    }
  }

  const { calls } = await client.video.queryCalls({
    filter_conditions: { id: callId },
    limit: 10,
  });
  const resolvedCall =
    calls.find(
      ({ call }) => call.type === STREAM_CALL_TYPE && call.custom?.meeting_deleted_by_owner !== true,
    )?.call ??
    calls.find(
      ({ call }) => call.type !== "default" && call.custom?.meeting_deleted_by_owner !== true,
    )?.call;
  if (
    resolvedCall &&
    (isPersonalRoomLink ||
      resolvedCall.id === resolvedCall.created_by.id ||
      resolvedCall.custom?.is_personal_room === true) &&
    !(await isCurrentPersonalRoomLink(client, callId, resolvedCall.created_by.id))
  ) {
    return { ok: false as const, message: "This Personal Room link has been replaced." };
  }
  return resolvedCall
    ? { ok: true as const, callType: resolvedCall.type }
    : { ok: false as const, message: "No meeting uses this link." };
}

export async function requestMeetingAdmission(callId: string, callType: string) {
  const session = await getServerSession(authOptions);
  const user = session?.user;
  if (!user?.id) throw new Error("Sign in to request access to this meeting.");
  validateCallId(callId);
  validateCallType(callType);

  const call = getClient().video.call(callType, callId);
  const { call: data } = await call.get();
  const custom = data.custom as Record<string, unknown>;
  if (data.created_by.id === user.id) {
    return { status: "approved" as const };
  }
  if (custom.require_approval !== true) {
    await addStreamCallMember(callType, callId, user.id, user.name || user.username || user.id);
    return { status: "approved" as const };
  }

  const invitations = decryptMeetingInvitations(custom.allowed_participants_encrypted)
    .map((identity) => identity.toLowerCase());
  const identityValues = [user.email, user.username, user.id]
    .filter((identity): identity is string => Boolean(identity))
    .map((identity) => identity.trim().toLowerCase());
  if (identityValues.some((identity) => invitations.includes(identity))) {
    await addStreamCallMember(callType, callId, user.id, user.name || user.username || user.id);
    return { status: "approved" as const };
  }

  const existing = Object.entries(custom).find(
    ([key, value]) =>
      key.startsWith(requestPrefix) &&
      isAdmissionRecord(value) &&
      value.kind === "member" &&
      value.user_id === user.id &&
      value.status === "pending",
  );
  if (existing) return { status: "pending" as const, requestId: existing[0].slice(requestPrefix.length) };

  const requestId = randomUUID().replace(/-/g, "");
  const request: AdmissionRecord = {
    kind: "member",
    status: "pending",
    user_id: user.id,
    name: user.name?.trim() || user.username || "Meeting attendee",
    username: user.username || undefined,
    requested_at: new Date().toISOString(),
  };
  await call.update({ custom: { ...custom, [`${requestPrefix}${requestId}`]: request } });
  return { status: "pending" as const, requestId };
}

export async function getMeetingAdmissionStatus(
  callId: string,
  callType: string,
  requestId: string,
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to check your meeting request.");
  validateCallId(callId);
  validateCallType(callType);

  const { call } = await getClient().video.call(callType, callId).get();
  const custom = call.custom as Record<string, unknown>;
  if (call.created_by.id === session.user.id) {
    return "approved";
  }
  if (custom.require_approval !== true) {
    await addStreamCallMember(
      callType,
      callId,
      session.user.id,
      session.user.name || session.user.username || session.user.id,
    );
    return "approved";
  }
  const invitations = decryptMeetingInvitations(custom.allowed_participants_encrypted)
    .map((identity) => identity.toLowerCase());
  const identityValues = [session.user.email, session.user.username, session.user.id]
    .filter((identity): identity is string => Boolean(identity))
    .map((identity) => identity.trim().toLowerCase());
  if (identityValues.some((identity) => invitations.includes(identity))) {
    await addStreamCallMember(
      callType,
      callId,
      session.user.id,
      session.user.name || session.user.username || session.user.id,
    );
    return "approved";
  }
  const request = getRequest(custom, requestId);
  if (request.kind !== "member" || request.user_id !== session.user.id) {
    throw new Error("This approval request does not belong to you.");
  }
  return request.status;
}

export async function getGuestAdmissionStatus(
  callId: string,
  callType: string,
  requestId: string,
  guestId: string,
  name: string,
  proof: string,
) {
  validateCallId(callId);
  validateCallType(callType);
  if (!/^guest_[0-9a-f]{32}$/.test(guestId)) throw new Error("Invalid guest session.");
  if (!isValidGuestProof(callId, guestId, name, proof)) throw new Error("Invalid guest session.");

  const { call } = await getClient().video.call(callType, callId).get();
  if (call.custom.allow_guests !== true) return "rejected";
  if (call.custom.require_approval !== true) {
    await addStreamCallMember(callType, callId, guestId, name);
    return "approved";
  }
  const request = getRequest(call.custom as Record<string, unknown>, requestId);
  if (request.kind !== "guest" || request.user_id !== guestId) {
    throw new Error("This approval request does not belong to you.");
  }
  return request.status;
}

export async function approveMeetingAdmission(
  callId: string,
  callType: string,
  requestId: string,
  approved: boolean,
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("Sign in to manage meeting requests.");
  validateCallId(callId);
  validateCallType(callType);

  const call = getClient().video.call(callType, callId);
  const { call: data } = await call.get();
  if (data.created_by.id !== session.user.id) {
    throw new Error("Only the meeting owner can approve participants.");
  }
  const custom = data.custom as Record<string, unknown>;
  const request = getRequest(custom, requestId);
  if (request.status !== "pending") throw new Error("This request has already been resolved.");
  if (approved) {
    await addStreamCallMember(callType, callId, request.user_id, request.name);
  }
  await updateRequest(call, custom, requestId, request, approved ? "approved" : "rejected");
}
