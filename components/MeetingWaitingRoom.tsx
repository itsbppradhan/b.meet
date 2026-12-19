"use client";

import { Button } from "@heroui/react";
import { Clock3 } from "lucide-react";
import Link from "next/link";

const MeetingWaitingRoom = ({ name }: { name: string }) => (
  <main className="flex min-h-dvh items-center justify-center bg-[#F4F4F2] px-4 py-8 text-[#141414]">
    <section className="w-full max-w-md rounded-[28px] bg-white p-6 text-center sm:p-8">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#DCE5E1]">
        <Clock3 size={20} aria-hidden="true" />
      </span>
      <p className="mt-4 text-sm text-zinc-500">Request sent for {name}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Waiting for the host</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        You can join as soon as the host approves your request. This page will update automatically.
      </p>
      <Button
        as={Link}
        href="/"
        className="mt-6 h-11 w-full rounded-full bg-[#F4F4F2] text-[#141414]"
      >
        Back to schedule
      </Button>
    </section>
  </main>
);

export default MeetingWaitingRoom;
