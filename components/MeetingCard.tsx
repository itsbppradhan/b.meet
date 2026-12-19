"use client";

import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@heroui/react";
import { CalendarDays, Copy, Play, Settings2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type MeetingCardAction = {
  key: string;
  label: string;
  onPress: () => void;
  color?: "default" | "danger";
};

interface MeetingCardProps {
  title: string;
  date: string;
  meetingId?: string;
  meetingCode?: string;
  roomSubtitle?: string;
  highlight?: string;
  variant?: "sage" | "light" | "dark";
  isPreviousMeeting?: boolean;
  buttonText?: string;
  showCopyLink?: boolean;
  actions?: MeetingCardAction[];
  handleClick: () => void;
  link: string;
}

const cardStyles = {
  sage: "bg-[#DCE5E1] text-[#141414]",
  light: "border border-black/5 bg-[#F4F4F2] text-[#141414]",
  dark: "bg-[#1A1A1A] text-white",
};

const MeetingCard = ({
  title,
  date,
  meetingId,
  meetingCode,
  roomSubtitle = "B.Meet room",
  highlight,
  variant = "light",
  isPreviousMeeting,
  handleClick,
  link,
  buttonText = "Start Meeting",
  showCopyLink = true,
  actions = [],
}: MeetingCardProps) => {
  const { toast } = useToast();
  const isDark = variant === "dark";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: "Meeting link copied" });
    } catch {
      toast({ title: "Could not copy the meeting link" });
    }
  };

  const copyMeetingCode = async () => {
    if (!meetingCode) return;
    try {
      await navigator.clipboard.writeText(meetingCode);
      toast({ title: "Meeting code copied" });
    } catch {
      toast({ title: "Could not copy the meeting code" });
    }
  };

  return (
    <article className={`flex min-h-[220px] flex-col justify-between rounded-3xl p-5 sm:p-6 ${cardStyles[variant]}`}>
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs ${isDark ? "bg-white/10 text-white/80" : "bg-white/75 text-zinc-600"}`}>
            <CalendarDays size={14} aria-hidden="true" />
            {date}
          </span>
          {actions.length > 0 ? (
            <Dropdown
              placement="bottom-end"
              classNames={{
                content: "min-w-44 rounded-2xl border border-black/5 bg-white p-2 text-[#141414] shadow-none",
              }}
            >
              <DropdownTrigger>
                <Button
                  isIconOnly
                  aria-label="Meeting options"
                  className={`size-9 min-w-9 rounded-full ${isDark ? "bg-white/10 text-white" : "bg-white text-[#141414]"}`}
                >
                  <Settings2 size={16} aria-hidden="true" />
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Meeting options" className="min-w-44 bg-white p-0 text-[#141414]">
                {actions.map((action) => (
                  <DropdownItem
                    key={action.key}
                    color={action.color}
                    className="rounded-xl px-3 py-2 data-[hover=true]:bg-[#F4F4F2]"
                    onPress={action.onPress}
                  >
                    {action.label}
                  </DropdownItem>
                ))}
              </DropdownMenu>
            </Dropdown>
          ) : null}
        </div>
        <p className={`mt-3 truncate text-xs ${isDark ? "text-white/50" : "text-zinc-500"}`}>{roomSubtitle}</p>
        <h2 className="mt-4 line-clamp-2 text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
        {highlight && <p className="mt-2 text-xs font-medium text-[#C95D4F]">{highlight}</p>}
      </div>

      <div className={`mt-5 flex items-center justify-between gap-3 rounded-[22px] p-3 sm:p-4 ${isDark ? "bg-white/10" : "bg-white/75"}`}>
        <div className="min-w-0">
          <p className="text-sm font-medium">{isPreviousMeeting ? "Meeting ended" : buttonText}</p>
          {meetingCode ? (
            <button
              type="button"
              aria-label={`Copy 9-digit meeting code ${meetingCode}`}
              className={`mt-1 inline-flex max-w-full items-center gap-2 rounded-full text-xs font-mono tracking-widest ${
                isDark ? "text-white/75" : "text-zinc-600"
              }`}
              onClick={copyMeetingCode}
            >
              <span className="truncate">Code {meetingCode}</span>
              <Copy size={12} aria-hidden="true" />
            </button>
          ) : (
            <p className={`mt-1 truncate text-xs ${isDark ? "text-white/60" : "text-zinc-500"}`}>
              {meetingId ? `Meeting ID: ${meetingId}` : roomSubtitle}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!isPreviousMeeting && (
            <Button
              isIconOnly
              aria-label={buttonText}
              className={`size-11 min-w-11 rounded-full ${isDark ? "bg-white text-[#141414]" : "bg-[#141414] text-white"}`}
              onPress={handleClick}
            >
              <Play size={16} fill="currentColor" />
            </Button>
          )}
          {showCopyLink && (
            <Button
              isIconOnly
              aria-label="Copy meeting link"
              className={`size-11 min-w-11 rounded-full ${isDark ? "bg-white/10 text-white" : "bg-[#ECECE9] text-[#141414]"}`}
              onPress={copyLink}
            >
              <Copy size={16} />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};

export default MeetingCard;
