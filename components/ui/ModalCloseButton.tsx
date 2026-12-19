"use client";

import { Button } from "@heroui/react";
import { X } from "lucide-react";

const ModalCloseButton = ({
  onPress,
  isDisabled = false,
  label = "Close dialog",
}: {
  onPress: () => void;
  isDisabled?: boolean;
  label?: string;
}) => (
  <Button
    isIconOnly
    aria-label={label}
    isDisabled={isDisabled}
    className="absolute right-5 top-4 z-10 size-9 min-w-9 rounded-full bg-white text-[#141414]"
    onPress={onPress}
  >
    <X size={16} aria-hidden="true" />
  </Button>
);

export default ModalCloseButton;
