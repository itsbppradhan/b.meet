"use client";

import { useEffect, useState } from "react";
import { useGetCalls } from "@/hooks/useGetCalls";
import {
  areBrowserNotificationsEnabled,
  browserNotificationsChangeEvent,
  showBrowserNotification,
} from "@/lib/browser-notifications";

const reminderLeadTime = 10 * 60 * 1000;

const MeetingNotifications = () => {
  const { upcomingCalls, reloadCalls } = useGetCalls();
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const updatePreference = () => setEnabled(areBrowserNotificationsEnabled());
    updatePreference();
    window.addEventListener(browserNotificationsChangeEvent, updatePreference);
    window.addEventListener("storage", updatePreference);
    return () => {
      window.removeEventListener(browserNotificationsChangeEvent, updatePreference);
      window.removeEventListener("storage", updatePreference);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const checkUpcomingCalls = () => {
      const now = Date.now();
      for (const call of upcomingCalls) {
        const startsAt = call.state.startsAt;
        if (!startsAt) continue;
        const timeUntilStart = startsAt.getTime() - now;
        const reminderKey = `b.meet.reminded.${call.type}.${call.id}.${startsAt.getTime()}`;
        if (timeUntilStart > reminderLeadTime || timeUntilStart <= 0 || window.sessionStorage.getItem(reminderKey)) {
          continue;
        }

        if (showBrowserNotification("Meeting starting soon", {
          body: `${typeof call.state.custom?.description === "string" ? call.state.custom.description : "Your meeting"} starts in less than 10 minutes.`,
          tag: reminderKey,
        })) {
          window.sessionStorage.setItem(reminderKey, "true");
        }
      }
    };

    checkUpcomingCalls();
    const interval = window.setInterval(() => {
      checkUpcomingCalls();
      void reloadCalls();
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [enabled, upcomingCalls, reloadCalls]);

  return null;
};

export default MeetingNotifications;
