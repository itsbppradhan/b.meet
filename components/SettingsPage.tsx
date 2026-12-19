"use client";

import { getGuestAccessDefault, setGuestAccessDefault } from "@/lib/guest-access";
import { areBrowserNotificationsEnabled, setBrowserNotificationsEnabled } from "@/lib/browser-notifications";
import { useEffect, useState } from "react";
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useToast } from "@/hooks/use-toast";
import { deleteAllMeetings, regeneratePersonalRoomLink } from "@/actions/settings.actions";
import ModalCloseButton from "@/components/ui/ModalCloseButton";
import GuestAccessToggle from "./GuestAccessToggle";

const SettingsPage = () => {
  const [allowGuestsByDefault, setAllowGuestsByDefault] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");
  const [notificationError, setNotificationError] = useState("");
  const [isRoomDialogOpen, setIsRoomDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteRecordings, setDeleteRecordings] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    setAllowGuestsByDefault(getGuestAccessDefault());
    setNotificationsEnabled(areBrowserNotificationsEnabled());
    if ("Notification" in window) setNotificationPermission(Notification.permission);
  }, []);

  const updatePreference = (enabled: boolean) => {
    setAllowGuestsByDefault(enabled);
    setGuestAccessDefault(enabled);
  };

  const updateNotifications = async () => {
    setNotificationError("");
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      setBrowserNotificationsEnabled(false);
      return;
    }

    if (!("Notification" in window)) {
      setNotificationError("This browser does not support notifications.");
      return;
    }

    try {
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      setNotificationPermission(permission);
      const enabled = permission === "granted";
      setNotificationsEnabled(enabled);
      setBrowserNotificationsEnabled(enabled);
      if (!enabled) {
        setNotificationError(
          permission === "denied"
            ? "Notifications are blocked for this site. Allow them in your browser settings."
            : "Allow notifications in the browser prompt to enable chat alerts and meeting reminders.",
        );
      }
    } catch (cause) {
      setNotificationError(cause instanceof Error ? cause.message : "Could not update notification permission.");
    }
  };

  const regenerateRoomLink = async () => {
    setIsSaving(true);
    try {
      await regeneratePersonalRoomLink();
      toast({ title: "Personal Room link regenerated", description: "The previous link has been disabled." });
      setIsRoomDialogOpen(false);
    } catch (cause) {
      toast({
        title: "Could not regenerate your Personal Room link",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const removeMeetings = async () => {
    setIsSaving(true);
    try {
      const { deletedMeetings, recordingsDeleted } = await deleteAllMeetings(deleteRecordings);
      toast({
        title: `${deletedMeetings} meeting${deletedMeetings === 1 ? "" : "s"} removed`,
        description: recordingsDeleted
          ? "Meeting recordings were permanently deleted too."
          : "Recordings were kept and remain available in Recordings.",
      });
      setIsDeleteDialogOpen(false);
      setDeleteRecordings(false);
    } catch (cause) {
      toast({
        title: "Could not delete all meetings",
        description: cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
      <header>
        <p className="text-sm text-zinc-500">Personalize your meetings</p>
        <h1 className="mt-1 text-[34px] font-medium leading-tight tracking-[-0.055em] sm:text-[42px]">
          Settings
        </h1>
      </header>
      <div className="space-y-3 rounded-[28px] bg-[#DCE5E1] p-5 sm:p-6">
        <h2 className="text-lg font-medium">Guest access</h2>
        <GuestAccessToggle isEnabled={allowGuestsByDefault} onChange={updatePreference} />
        <p className="px-1 text-xs leading-relaxed text-zinc-600">
          This is the default for new meetings on this device. You can override it for each meeting; existing meetings are unchanged.
        </p>
      </div>
      <div className="space-y-3 rounded-[28px] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-medium">Browser notifications</h2>
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#F4F4F2] p-4">
          <span>
            <span className="block text-sm font-medium text-[#141414]">Chat alerts and meeting reminders</span>
            <span className="mt-1 block text-xs text-zinc-500">
              Get an alert for new meeting messages and when a meeting starts in less than 10 minutes.
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-label="Enable browser notifications"
            aria-checked={notificationsEnabled}
            onClick={() => void updateNotifications()}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
              notificationsEnabled ? "bg-[#141414]" : "bg-[#ECECE9]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-1 top-1 size-5 rounded-full bg-white transition-transform ${
                notificationsEnabled ? "translate-x-5" : ""
              }`}
            />
          </button>
        </div>
        {notificationError ? (
          <p role="alert" className="px-1 text-xs text-[#A53F35]">{notificationError}</p>
        ) : notificationPermission === "denied" ? (
          <p className="px-1 text-xs text-zinc-500">
            Notifications are blocked by your browser. Change the site permission in browser settings to enable them.
          </p>
        ) : (
          <p className="px-1 text-xs text-zinc-500">
            Notifications are delivered while b.meet is open. Push alerts when the app is closed aren’t enabled.
          </p>
        )}
      </div>
      <div className="space-y-3 rounded-[28px] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-medium">Personal Room</h2>
        <p className="text-xs leading-relaxed text-zinc-600">
          Generate a fresh invitation link and disable the previous Personal Room link.
        </p>
        <Button
          className="h-11 rounded-full bg-[#141414] px-5 text-sm font-medium text-white"
          onPress={() => setIsRoomDialogOpen(true)}
        >
          Regenerate room link
        </Button>
      </div>
      <div className="space-y-3 rounded-[28px] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-medium">Delete meetings</h2>
        <p className="text-xs leading-relaxed text-zinc-600">
          Delete all your scheduled and instant meetings, including meetings in progress. Your Personal Room is not affected, and meeting chats will be cleared.
        </p>
        <Button
          className="h-11 rounded-full bg-[#D16658] px-5 text-sm font-medium text-white"
          onPress={() => setIsDeleteDialogOpen(true)}
        >
          Delete all meetings
        </Button>
      </div>

      <Modal
        isOpen={isRoomDialogOpen}
        onOpenChange={(open) => {
          if (!isSaving) setIsRoomDialogOpen(open);
        }}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton
            onPress={() => setIsRoomDialogOpen(false)}
            isDisabled={isSaving}
          />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">Regenerate Personal Room link?</ModalHeader>
          <ModalBody className="px-6 py-2 text-sm text-zinc-600">
            The current link will stop working, and its recordings and related call data will be permanently deleted. You can copy the new link from your Personal Room page.
          </ModalBody>
          <ModalFooter className="flex flex-col gap-2 px-6 pb-6">
            <Button
              className="h-12 w-full rounded-full bg-[#D16658] font-medium text-white"
              isDisabled={isSaving}
              isLoading={isSaving}
              onPress={regenerateRoomLink}
            >
              Regenerate link
            </Button>
            <Button
              className="h-12 w-full rounded-full bg-white text-[#141414]"
              isDisabled={isSaving}
              onPress={() => setIsRoomDialogOpen(false)}
            >
              Keep current link
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={isDeleteDialogOpen}
        onOpenChange={(open) => {
          if (!isSaving) setIsDeleteDialogOpen(open);
        }}
        placement="center"
        backdrop="blur"
        hideCloseButton
        classNames={{ backdrop: "bg-black/40", base: "rounded-[28px] bg-[#F4F4F2] text-[#141414]" }}
      >
        <ModalContent className="relative">
          <ModalCloseButton
            onPress={() => setIsDeleteDialogOpen(false)}
            isDisabled={isSaving}
          />
          <ModalHeader className="px-6 pt-14 text-xl font-semibold">Delete all your meetings?</ModalHeader>
          <ModalBody className="space-y-4 px-6 py-2 text-sm text-zinc-600">
            <p>
              This removes every scheduled and instant meeting you own, including meetings in progress. Your Personal Room will remain, and meeting chats will be cleared.
            </p>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-white p-4 text-[#141414]">
              <input
                type="checkbox"
                checked={deleteRecordings}
                onChange={(event) => setDeleteRecordings(event.target.checked)}
                className="mt-0.5 size-4 accent-[#D16658]"
              />
              <span>
                <span className="block text-sm font-medium">Also permanently delete recordings</span>
                <span className="mt-1 block text-xs text-zinc-500">Unchecked recordings are kept and remain available in Recordings.</span>
              </span>
            </label>
          </ModalBody>
          <ModalFooter className="flex flex-col gap-2 px-6 pb-6">
            <Button
              className="h-12 w-full rounded-full bg-[#D16658] font-medium text-white"
              isDisabled={isSaving}
              isLoading={isSaving}
              onPress={removeMeetings}
            >
              Delete all meetings
            </Button>
            <Button
              className="h-12 w-full rounded-full bg-white text-[#141414]"
              isDisabled={isSaving}
              onPress={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </section>
  );
};

export default SettingsPage;
