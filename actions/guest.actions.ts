"use server";

import { StreamClient } from "@stream-io/node-sdk";
import { randomUUID } from "node:crypto";
import { createGuestProof, isValidGuestProof } from "@/lib/guest-session";
import { addStreamCallMember } from "@/lib/stream-call-members";
import { assertSupportedStreamCallType } from "@/lib/stream-call-type";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;
const requestPrefix = "join_request_";

const loadGuestCall = async (callId: string, callType: string) => {
  if (!/^[\w-]{1,60}$/.test(callId)) throw new Error("Invalid meeting ID.");
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");
  assertSupportedStreamCallType(callType);
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");

  const client = new StreamClient(apiKey, apiSecret);
  const streamCall = client.video.call(callType, callId);
  const { call } = await streamCall.get();
  return { client, streamCall, call };
};

export async function createGuestSession(callId: string, callType: string, name: string) {
  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 50) {
    return { ok: false as const, reason: "invalid-name" as const, message: "Enter a name between 1 and 50 characters." };
  }

  if (!/^[\w-]{1,60}$/.test(callId)) {
    return { ok: false as const, reason: "invalid-meeting" as const, message: "Enter a valid meeting link or ID." };
  }
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");
  const { client, streamCall, call } = await loadGuestCall(callId, callType);
  if (call.custom.allow_guests !== true) {
    return {
      ok: false as const,
      reason: "guest-access-disabled" as const,
      message: "Guest access is off for this meeting. Sign in or ask the host to enable it.",
    };
  }

  const id = `guest_${randomUUID().replace(/-/g, "")}`;
  const guest = {
    id,
    name: normalizedName,
    proof: createGuestProof(callId, id, normalizedName),
  };
  let requestId: string | undefined;
  if (call.custom.require_approval === true) {
    requestId = randomUUID().replace(/-/g, "");
    const custom = call.custom as Record<string, unknown>;
    await streamCall.update({
      custom: {
        ...custom,
        [`${requestPrefix}${requestId}`]: {
          kind: "guest",
          status: "pending",
          user_id: id,
          name: normalizedName,
          requested_at: new Date().toISOString(),
        },
      },
    });
  } else {
    await addStreamCallMember(callType, callId, id, normalizedName);
  }

  return {
    ok: true as const,
    guest,
    status: requestId ? ("pending" as const) : ("approved" as const),
    requestId,
  };
}

export async function getGuestToken(
  callId: string,
  callType: string,
  guestId: string,
  name: string,
  proof: string,
  requestId?: string,
) {
  if (
    !/^[\w-]{1,60}$/.test(callId) ||
    !/^[\w-]{1,60}$/.test(callType) ||
    !/^guest_[0-9a-f]{32}$/.test(guestId) ||
    !isValidGuestProof(callId, guestId, name, proof)
  ) {
    throw new Error("Invalid guest session.");
  }
  assertSupportedStreamCallType(callType);
  const { client, call } = await loadGuestCall(callId, callType);
  if (call.custom.allow_guests !== true) throw new Error("Guest access is disabled.");
  if (call.custom.require_approval === true) {
    if (!requestId || !/^[0-9a-f]{32}$/.test(requestId)) {
      throw new Error("Meeting approval is required.");
    }
    const request = call.custom[`join_request_${requestId}`];
    if (
      typeof request !== "object" ||
      request === null ||
      !("user_id" in request) ||
      request.user_id !== guestId ||
      !("status" in request) ||
      request.status !== "approved"
    ) {
      throw new Error("Waiting for the host to approve your request.");
    }
  }
  await addStreamCallMember(callType, callId, guestId, name);
  return client.generateUserToken({
    user_id: guestId,
    validity_in_seconds: 60 * 60,
  });
}
