"use client";

import { getMeetingChatCredentials } from "@/actions/chat.actions";
import { Button, Input } from "@heroui/react";
import { StreamChat, type MessageResponse } from "stream-chat";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";

type MeetingChatProps = {
  callId: string;
  callType: string;
  guest?: { id: string; name: string; proof: string; requestId?: string };
  onClose: () => void;
  onIncomingMessage?: (message: MessageResponse) => void;
};

const MeetingChat = ({ callId, callType, guest, onClose, onIncomingMessage }: MeetingChatProps) => {
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isConnecting, setIsConnecting] = useState(true);
  const channelRef = useRef<ReturnType<StreamChat["channel"]>>();
  const listRef = useRef<HTMLDivElement>(null);
  const seenMessageIdsRef = useRef(new Set<string>());
  const onIncomingMessageRef = useRef(onIncomingMessage);

  useEffect(() => {
    onIncomingMessageRef.current = onIncomingMessage;
  }, [onIncomingMessage]);

  useEffect(() => {
    let active = true;
    let chatClient: StreamChat | undefined;
    let channel: ReturnType<StreamChat["channel"]> | undefined;
    let subscription: { unsubscribe: () => void } | undefined;

    const connect = async () => {
      setIsConnecting(true);
      setMessages([]);
      setError("");
      seenMessageIdsRef.current.clear();
      try {
        const credentials = await getMeetingChatCredentials(callId, callType, guest);
        if (!active) return;

        chatClient = new StreamChat(credentials.apiKey);
        await chatClient.connectUser(credentials.user, credentials.token);
        channel = chatClient.channel("messaging", credentials.channelId);
        await channel.watch();
        const state = await channel.query({ messages: { limit: 30 } });
        if (!active) {
          await channel.stopWatching();
          await chatClient.disconnectUser();
          return;
        }

        channelRef.current = channel;
        setMessages(state.messages);
        seenMessageIdsRef.current = new Set(state.messages.map((item) => item.id));
        subscription = channel.on("message.new", (event) => {
          if (event.message) {
            const incomingMessage = event.message as MessageResponse;
            if (seenMessageIdsRef.current.has(incomingMessage.id)) return;
            seenMessageIdsRef.current.add(incomingMessage.id);
            setMessages((current) =>
              [...current, incomingMessage],
            );
            if (incomingMessage.user?.id !== credentials.user.id) {
              onIncomingMessageRef.current?.(incomingMessage);
            }
          }
        });
        setIsConnecting(false);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not connect to meeting chat.");
          setIsConnecting(false);
        }
      }
    };

    void connect();
    return () => {
      active = false;
      subscription?.unsubscribe();
      channelRef.current = undefined;
      if (channel) void channel.stopWatching();
      if (chatClient?.userID) void chatClient.disconnectUser();
    };
  }, [callId, callType, guest]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();
    const channel = channelRef.current;
    if (!text || !channel || isSending) return;

    setIsSending(true);
    setError("");
    try {
      await channel.sendMessage({ message: { text } });
      setMessage("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Message could not be sent.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="flex h-full min-h-0 w-full min-w-0 flex-col bg-[#F4F4F2]" aria-label="Meeting chat">
      <header className="flex h-12 shrink-0 items-center justify-between rounded-t-3xl border-b border-black/5 bg-[#F4F4F2] px-4 lg:hidden">
        <h2 className="text-sm font-semibold">Meeting chat</h2>
        <Button isIconOnly aria-label="Close chat" className="size-9 min-w-9 rounded-full bg-white" onPress={onClose}>
          <X size={16} aria-hidden="true" />
        </Button>
      </header>

      <div ref={listRef} className="min-h-0 min-w-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {error && <p role="alert" className="rounded-2xl bg-[#D16658]/10 p-3 text-xs text-[#A53F35]">{error}</p>}
        {isConnecting && <p className="py-8 text-center text-xs text-zinc-500">Connecting to meeting chat…</p>}
        {!error && messages.length === 0 && (
          !isConnecting && <p className="py-8 text-center text-xs text-zinc-500">Messages in this meeting will appear here.</p>
        )}
        {messages.map((item) => (
          <article key={item.id} className="rounded-2xl bg-white p-3">
            <p className="text-[11px] font-medium text-zinc-500">{item.user?.name || "Participant"}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#141414]">{item.text}</p>
          </article>
        ))}
      </div>

      <form className="flex w-full min-w-0 shrink-0 items-center gap-2 border-t border-black/5 bg-[#F4F4F2] p-3" onSubmit={sendMessage}>
        <Input
          aria-label="Write a message"
          placeholder="Write a message…"
          value={message}
          onValueChange={setMessage}
          classNames={{
            inputWrapper: "rounded-full border border-black/5 bg-white shadow-none",
          }}
        />
        <Button
          isIconOnly
          aria-label="Send message"
          isDisabled={!message.trim() || isSending || isConnecting || !channelRef.current}
          isLoading={isSending}
          className="size-10 min-w-10 rounded-full bg-[#141414] text-white"
          type="submit"
        >
          <Send size={16} aria-hidden="true" />
        </Button>
      </form>
    </section>
  );
};

export default MeetingChat;
