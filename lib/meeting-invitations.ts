import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const getKey = () => {
  const secret = process.env.STREAM_SECRET_KEY;
  if (!secret) throw new Error("Meeting access settings are not configured.");
  return createHash("sha256").update(secret).digest();
};

export function parseMeetingInvitations(value: string) {
  const identities = value
    .split(/[\n,;]+/)
    .map((identity) => identity.trim().toLocaleLowerCase())
    .filter(Boolean);

  if (identities.length > 50 || identities.some((identity) => !/^[\w.@+-]{1,254}$/.test(identity))) {
    throw new Error("Enter up to 50 valid email addresses or usernames.");
  }
  return Array.from(new Set(identities));
}

export function encryptMeetingInvitations(identities: string[]) {
  const key = getKey();
  return identities.map((identity) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update(identity, "utf8"), cipher.final()]);
    return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ciphertext.toString("hex")}`;
  });
}

export function decryptMeetingInvitations(encrypted: unknown) {
  if (!Array.isArray(encrypted)) return [];
  const key = getKey();

  return encrypted.map((value) => {
    if (typeof value !== "string") throw new Error("Meeting access settings are invalid.");
    const [version, ivHex, tagHex, ciphertextHex] = value.split(":");
    if (
      version !== "v1" ||
      !/^[\da-f]{24}$/.test(ivHex || "") ||
      !/^[\da-f]{32}$/.test(tagHex || "") ||
      !/^[\da-f]+$/.test(ciphertextHex || "")
    ) {
      throw new Error("Meeting access settings are invalid.");
    }

    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextHex, "hex")),
      decipher.final(),
    ]).toString("utf8");
  });
}
