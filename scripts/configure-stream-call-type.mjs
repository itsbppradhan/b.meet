import { StreamClient } from "@stream-io/node-sdk";

const callTypeName = process.argv[2] || "strict";
const applyChanges = process.argv.includes("--apply");
const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

if (!/^[\w-]{1,60}$/.test(callTypeName)) {
  throw new Error("Provide a valid Stream call type name.");
}
if (!apiKey || !apiSecret) {
  throw new Error("Set NEXT_PUBLIC_STREAM_API_KEY and STREAM_SECRET_KEY before running this script.");
}

const client = new StreamClient(apiKey, apiSecret);
const current = await client.video.getCallType({ name: callTypeName });
const grants = Object.fromEntries(
  Object.entries(current.grants).map(([role, permissions]) => [role, [...permissions]]),
);
const participantGrants = grants.user || [];

grants.user = participantGrants.filter((permission) => permission !== "join-call");
if (grants.guest) {
  grants.guest = grants.guest.filter((permission) => permission !== "join-call");
}
grants.call_member = Array.from(
  new Set([...(grants.call_member || []), ...participantGrants, "join-call"]),
);
for (const role of ["host", "admin"]) {
  grants[role] = Array.from(
    new Set([...(grants[role] || []), "join-call", "mute-users", "kick-user", "remove-call-member"]),
  );
}

console.log(`Call type: ${callTypeName}`);
console.log("join-call roles: call_member, host, admin");
console.log("join-call removed from: user, guest");
console.log("mute-users, kick-user, and remove-call-member granted to: host, admin");
console.log("Existing user grants copied to call_member; other role grants preserved.");

if (!applyChanges) {
  console.log("Dry run only. Add --apply to save these changes.");
} else {
  await client.video.updateCallType({ name: callTypeName, grants });
  console.log("Call type permissions updated.");
}
