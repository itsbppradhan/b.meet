const preferenceKey = "b.meet.browser-notifications";
const preferenceEvent = "b.meet.browser-notifications-change";

export const areBrowserNotificationsEnabled = () =>
  typeof window !== "undefined" &&
  typeof Notification !== "undefined" &&
  Notification.permission === "granted" &&
  window.localStorage.getItem(preferenceKey) === "true";

export const setBrowserNotificationsEnabled = (enabled: boolean) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(preferenceKey, String(enabled));
  window.dispatchEvent(new Event(preferenceEvent));
};

export const browserNotificationsChangeEvent = preferenceEvent;

export const showBrowserNotification = (title: string, options: NotificationOptions) => {
  if (!areBrowserNotificationsEnabled()) return false;
  const notification = new Notification(title, options);
  notification.onclick = () => window.focus();
  return true;
};
