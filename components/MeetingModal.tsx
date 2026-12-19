"use client";

import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { ReactNode } from "react";
import ModalCloseButton from "@/components/ui/ModalCloseButton";

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  className?: string;
  children?: ReactNode;
  handleClick?: () => void | Promise<void>;
  buttonText?: string;
  image?: string;
  buttonIcon?: string;
  isLoading?: boolean;
}

export default function MeetingModal({
  isOpen,
  onClose,
  title,
  className,
  children,
  handleClick,
  buttonText = "Schedule Meeting",
  isLoading = false,
}: MeetingModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      placement="center"
      backdrop="blur"
      hideCloseButton
      classNames={{
        backdrop: "bg-black/40",
        base: "relative rounded-[28px] border border-black/5 bg-[#F4F4F2] text-[#141414]",
      }}
    >
      <ModalContent className="relative">
        <ModalCloseButton onPress={onClose} isDisabled={isLoading} />
        <ModalHeader className={`px-6 pt-14 text-2xl font-semibold tracking-tight ${className || ""}`}>
          {title}
        </ModalHeader>
        <ModalBody className="gap-5 px-6 py-2">{children}</ModalBody>
        {handleClick && (
          <ModalFooter className="px-6 pb-6">
            <Button
              className="h-12 w-full rounded-full bg-[#141414] font-medium text-white"
              isDisabled={isLoading}
              isLoading={isLoading}
              onPress={handleClick}
            >
              {buttonText}
            </Button>
          </ModalFooter>
        )}
      </ModalContent>
    </Modal>
  );
}
