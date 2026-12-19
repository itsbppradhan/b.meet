const guestAccessPreferenceKey = "bmeet.allowGuestsByDefault";

export function getGuestAccessDefault() {
  return typeof window !== "undefined" &&
    window.localStorage.getItem(guestAccessPreferenceKey) === "true";
}

export function setGuestAccessDefault(enabled: boolean) {
  window.localStorage.setItem(guestAccessPreferenceKey, String(enabled));
}
