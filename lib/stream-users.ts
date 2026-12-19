import { StreamClient, UserRequest } from "@stream-io/node-sdk";

export async function upsertStreamUserProfile(
  client: StreamClient,
  user: Pick<UserRequest, "id" | "name" | "image">,
) {
  const { users } = await client.queryUsers({
    payload: { filter_conditions: { id: user.id }, limit: 1 },
  });

  if (users.length === 0) {
    await client.upsertUsers([user]);
    return;
  }

  const set: Record<string, string> = {};
  const unset: string[] = [];
  if (user.name) set.name = user.name;
  else unset.push("name");
  if (user.image) set.image = user.image;
  else unset.push("image");

  await client.updateUsersPartial({
    users: [{
      id: user.id,
      set,
      ...(unset.length > 0 ? { unset } : {}),
    }],
  });
}
