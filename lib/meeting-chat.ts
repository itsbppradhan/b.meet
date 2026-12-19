import { StreamClient } from "@stream-io/node-sdk";

export async function truncateMeetingChat(
  client: StreamClient,
  callId: string,
  callType: string,
) {
  const channelId = `meet-${callType}-${callId}`;
  const { channels } = await client.chat.queryChannels({
    filter_conditions: { type: "messaging", id: channelId },
    limit: 1,
  });
  if (channels.length > 0) {
    await client.chat.channel("messaging", channelId).truncate({ hard_delete: true });
  }
}
