"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk";
import { isValidGuestProof } from "@/lib/guest-session";
import { decryptMeetingInvitations } from "@/lib/meeting-invitations";
import { assertSupportedStreamCallType } from "@/lib/stream-call-type";
import { truncateMeetingChat } from "@/lib/meeting-chat";
import { upsertStreamUserProfile } from "@/lib/stream-users";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

export async function getMeetingChatCredentials(
  callId: string,
  callType: string,
  guest?: { id: string; name: string; proof: string; requestId?: string },
) {
  const session = await getServerSession(authOptions);
  const signedInUser = session?.user;

  if (!/^[\w-]{1,60}$/.test(callId)) throw new Error("Invalid meeting ID.");
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");
  assertSupportedStreamCallType(callType);
  if (!apiKey || !apiSecret) throw new Error("Stream chat is not configured.");

  const client = new StreamClient(apiKey, apiSecret);
  const call = client.video.call(callType, callId);
  const { call: callData } = await call.get();
  if (!signedInUser?.id && callData.custom.allow_guests !== true) {
    throw new Error("Guest access is disabled for this meeting.");
  }
  const memberAdmissionAllowed =
    !signedInUser?.id ||
    callData.created_by.id === signedInUser.id ||
    callData.custom.require_approval !== true ||
    decryptMeetingInvitations(callData.custom.allowed_participants_encrypted).some((identity) =>
      [signedInUser.email, signedInUser.username, signedInUser.id]
        .filter((value): value is string => Boolean(value))
        .some((value) => identity === value.trim().toLowerCase()),
    ) ||
    Object.values(callData.custom).some(
      (request) =>
        typeof request === "object" &&
        request !== null &&
        "kind" in request &&
        request.kind === "member" &&
        "status" in request &&
        request.status === "approved" &&
        "user_id" in request &&
        request.user_id === signedInUser.id,
    );
  if (!memberAdmissionAllowed) {
    throw new Error("The host must approve you before you can use meeting chat.");
  }
  const guestRequest =
    guest?.requestId && /^[0-9a-f]{32}$/.test(guest.requestId)
      ? callData.custom[`join_request_${guest.requestId}`]
      : undefined;
  const guestAdmissionAllowed =
    callData.custom.require_approval !== true ||
    (typeof guestRequest === "object" &&
      guestRequest !== null &&
      "user_id" in guestRequest &&
      guestRequest.user_id === guest?.id &&
      "status" in guestRequest &&
      guestRequest.status === "approved");
  const guestIsValid = Boolean(
    guest &&
      /^guest_[0-9a-f]{32}$/.test(guest.id) &&
      guest.name.trim() &&
      isValidGuestProof(callId, guest.id, guest.name, guest.proof) &&
      guestAdmissionAllowed,
  );
  if (!signedInUser?.id && !guestIsValid) {
    throw new Error("You must be signed in to use meeting chat.");
  }
  const user = signedInUser?.id
    ? {
        id: signedInUser.id,
        name: signedInUser.name || signedInUser.id,
        image: signedInUser.image || undefined,
      }
    : guest && guestIsValid
      ? { id: guest.id, name: guest.name.trim(), image: undefined }
      : undefined;
  if (!user) throw new Error("You must be signed in to use meeting chat.");

  await upsertStreamUserProfile(client, user);

  const channelId = `meet-${callType}-${callId}`;
  const channel = client.chat.channel("messaging", channelId);
  await channel.getOrCreate({
    data: {
      created_by_id: user.id,
      members: [{ user_id: user.id }],
      custom: { name: "Meeting chat" },
    },
  });
  await channel.update({ add_members: [{ user_id: user.id }] });

  return {
    apiKey,
    channelId,
    token: client.generateUserToken({
      user_id: user.id,
      validity_in_seconds: 60 * 60,
    }),
    user: {
      id: user.id,
      name: user.name,
      image: user.image,
    },
  };
}

export async function endMeetingForEveryone(callId: string, callType: string) {
  const session = await getServerSession(authOptions);
  const user = session?.user;

  if (!user?.id) throw new Error("Sign in to end this meeting.");
  if (!/^[\w-]{1,128}$/.test(callId)) throw new Error("Invalid meeting ID.");
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");
  assertSupportedStreamCallType(callType);
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");

  const client = new StreamClient(apiKey, apiSecret);
  const call = client.video.call(callType, callId);
  const { call: callData } = await call.get();
  if (callData.created_by.id !== user.id) {
    throw new Error("Only the meeting owner can end it for everyone.");
  }

  await call.end();

  try {
    await truncateMeetingChat(client, callId, callType);
  } catch (cause) {
    return {
      ok: false as const,
      message: cause instanceof Error ? cause.message : "The meeting ended, but chat could not be cleared.",
    };
  }

  return { ok: true as const };
}
