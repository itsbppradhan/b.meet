'use client';

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from "@heroui/react";
import { ArrowLeft, Clock3 } from "lucide-react";
import MeetingTypeList from "./MeetingTypeList";
import { useGetCalls } from "@/hooks/useGetCalls";

const MobileScheduleStatus = () => {
  const { upcomingCalls } = useGetCalls();
  const nextCall = upcomingCalls.reduce<(typeof upcomingCalls)[number] | undefined>((soonest, call) => {
    const startsAt = call.state.startsAt;
    return startsAt && (!soonest || startsAt < (soonest.state.startsAt ?? startsAt)) ? call : soonest;
  }, undefined);
  const title = nextCall?.state.custom?.description;

  if (!nextCall) {
    return (
      <Link href="/" className="font-sans text-[22px] font-semibold leading-none tracking-[-0.075em] sm:hidden">
        Anshu
      </Link>
    );
  }

  return (
    <Link
      href={`/meeting/${encodeURIComponent(nextCall.id)}?type=${encodeURIComponent(nextCall.type)}`}
      aria-label={`Join ${typeof title === "string" && title.trim() ? title : "upcoming meeting"}`}
      className="flex min-w-0 max-w-[min(15rem,calc(100vw-190px))] items-center gap-2 rounded-full border border-black/5 bg-white px-3 py-1.5 sm:hidden"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4F4F2]">
        <Clock3 size={17} aria-hidden="true" className="text-zinc-600" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-xs font-medium leading-4 text-[#141414]">
          {typeof title === "string" && title.trim() ? title : "Upcoming meeting"}
        </span>
        <span className="truncate text-[10px] leading-3 text-zinc-500">
          {nextCall.state.startsAt
            ? nextCall.state.startsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
            : "Your schedule is clear"}
        </span>
      </span>
    </Link>
  );
};

const Navbar = () => {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const isScheduleHome = pathname === "/";
  const isRecordingsPage = pathname.startsWith("/recordings");
  const isBackPage =
    isRecordingsPage ||
    pathname.startsWith("/previous") ||
    pathname.startsWith("/personal-room") ||
    pathname.startsWith("/settings");

  return (
    <header className="wco-titlebar-area sticky top-0 z-30 px-4 pt-3 sm:px-7">
      <nav
        aria-label="Main navigation"
        className={`wco-drag-region mx-auto flex h-14 max-w-[1180px] items-center justify-between rounded-full ${
          isScheduleHome
            ? "border-transparent bg-transparent px-0 backdrop-blur-none sm:border-black/5 sm:bg-white/90 sm:px-4 sm:backdrop-blur-xl"
            : isBackPage
              ? "border-transparent bg-transparent px-0 backdrop-blur-none sm:border-black/5 sm:bg-white/90 sm:px-4 sm:backdrop-blur-xl"
            : "border border-black/5 bg-white/90 px-4 backdrop-blur-xl"
        }`}
      >
        <div className="min-w-0 text-[#141414]">
          {isBackPage ? (
            <Link
              href="/"
              aria-label="Back to meeting schedule"
              title="Back to meeting schedule"
              className="flex size-10 items-center justify-center rounded-full bg-[#F4F4F2] text-[#141414]"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </Link>
          ) : (
            <>
              <span className="hidden font-sans text-[24px] font-semibold leading-none tracking-[-0.075em] sm:inline">
                <Link href="/" aria-label="Anshu home">Anshu</Link>
              </span>
              {isScheduleHome ? (
                <MobileScheduleStatus />
              ) : (
                <Link href="/" aria-label="Anshu home" className="font-sans text-[22px] font-semibold leading-none tracking-[-0.075em] sm:hidden">
                  Anshu
                </Link>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <MeetingTypeList />
          {session?.user && (
            <Dropdown
              placement="bottom-end"
              classNames={{
                content: "min-w-52 rounded-2xl border border-black/5 bg-white p-2 text-[#141414] shadow-none",
              }}
            >
              <DropdownTrigger>
                <Button
                  isIconOnly
                  aria-label="Open profile menu"
                  className="size-10 min-w-10 overflow-hidden rounded-full border border-black/5 bg-[#F4F4F2] p-0 text-sm font-semibold text-[#141414]"
                >
                  {session.user.image ? (
                    <Image
                      src={session.user.image}
                      alt=""
                      width={40}
                      height={40}
                      unoptimized
                      className="size-10 rounded-full object-cover"
                    />
                  ) : (
                    session.user.name?.trim().charAt(0).toUpperCase() || "A"
                  )}
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Profile actions" className="min-w-52 bg-white p-0 text-[#141414]">
                <DropdownItem key="recordings" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => router.push("/recordings")}>
                  Recordings
                </DropdownItem>
                <DropdownItem key="previous" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => router.push("/previous")}>
                  Previous meetings
                </DropdownItem>
                <DropdownItem key="personal-room" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => router.push("/personal-room")}>
                  Personal room
                </DropdownItem>
                <DropdownItem key="settings" className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]" onPress={() => router.push("/settings")}>
                  Settings
                </DropdownItem>
                <DropdownItem key="signout" color="danger" className="rounded-xl px-3 py-2" onPress={() => signOut({ callbackUrl: "/" })}>
                  Sign out
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          )}
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
