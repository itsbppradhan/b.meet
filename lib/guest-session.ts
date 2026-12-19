import { createHmac, timingSafeEqual } from "node:crypto";

const guestProof = (callId: string, guestId: string, name: string) => {
  const secret = process.env.STREAM_SECRET_KEY;
  if (!secret) throw new Error("Stream is not configured.");
  return createHmac("sha256", secret).update(`${callId}\n${guestId}\n${name}`).digest("hex");
};

export function createGuestProof(callId: string, guestId: string, name: string) {
  return guestProof(callId, guestId, name);
}

export function isValidGuestProof(
  callId: string,
  guestId: string,
  name: string,
  proof: string,
) {
  if (!/^[0-9a-f]{64}$/.test(proof)) return false;
  const expected = Buffer.from(guestProof(callId, guestId, name), "hex");
  return timingSafeEqual(expected, Buffer.from(proof, "hex"));
}
