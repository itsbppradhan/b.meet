import { StreamClient } from "@stream-io/node-sdk";
import { upsertStreamUserProfile } from "@/lib/stream-users";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

export async function addStreamCallMember(
  callType: string,
  callId: string,
  userId: string,
  name: string,
) {
  if (!apiKey || !apiSecret) throw new Error("Stream is not configured.");
  if (!/^[\w-]{1,128}$/.test(callId)) throw new Error("Invalid meeting ID.");
  if (!/^[\w-]{1,60}$/.test(callType)) throw new Error("Invalid meeting type.");

  const client = new StreamClient(apiKey, apiSecret);
  await upsertStreamUserProfile(client, { id: userId, name });
  await client.video.call(callType, callId).updateCallMembers({
    update_members: [{ user_id: userId, role: "call_member" }],
  });
}
