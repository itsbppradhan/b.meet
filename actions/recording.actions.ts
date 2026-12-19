"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

export async function deleteMeetingRecording(
  callId: string,
  callType: string,
  filename: string,
  recordingUrl: string,
  startTime: string,
) {
  const session = await getServerSession(authOptions);
  const user = session?.user;

  if (!user?.id) throw new Error("You must be signed in to delete a recording.");
  if (
    !/^[\w-]{1,128}$/.test(callId) ||
    !/^[\w-]{1,60}$/.test(callType) ||
    !filename ||
    filename.length > 512 ||
    !recordingUrl ||
    recordingUrl.length > 2048 ||
    !startTime ||
    startTime.length > 64 ||
    Number.isNaN(Date.parse(startTime))
  ) {
    throw new Error("Invalid recording details.");
  }
  if (!apiKey || !apiSecret) throw new Error("Stream recording management is not configured.");

  const client = new StreamClient(apiKey, apiSecret);
  const call = client.video.call(callType, callId);
  const { call: callData } = await call.get();

  if (callData.created_by.id !== user.id) {
    throw new Error("Only the meeting owner can delete its recordings.");
  }

  const { recordings } = await call.listRecordings();
  const matchingFilename = recordings.filter((item) => item.filename === filename);
  const matchingTime = matchingFilename.filter(
    (item) => new Date(item.start_time).getTime() === new Date(startTime).getTime(),
  );
  const recording =
    matchingFilename.find((item) => item.url === recordingUrl) ??
    (matchingTime.length === 1 ? matchingTime[0] : undefined) ??
    (matchingFilename.length === 1 ? matchingFilename[0] : undefined);
  if (!recording) {
    return {
      ok: false as const,
      message: matchingFilename.length
        ? "Could not uniquely identify this recording. Refresh the recordings page and try again."
        : "This recording is no longer available.",
    };
  }

  await call.deleteRecording({
    session: recording.session_id,
    filename,
  });
  return { ok: true as const };
}
