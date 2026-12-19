import type { Viewport } from "next";
import type { ReactNode } from "react";

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function MeetingLayout({ children }: { children: ReactNode }) {
  return children;
}
