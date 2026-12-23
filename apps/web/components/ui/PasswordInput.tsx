"use client";

import type { ComponentProps } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/input-group";

type PasswordInputProps = Omit<
  ComponentProps<typeof InputGroupInput>,
  "type"
> & {
  visible: boolean;
  onToggleVisibility: () => void;
  visiblePlaceholder?: string;
};

export default function PasswordInput({
  visible,
  onToggleVisibility,
  visiblePlaceholder,
  placeholder = "••••••••",
  disabled,
  ...props
}: Readonly<PasswordInputProps>) {
  const VisibilityIcon = visible ? EyeIcon : EyeOffIcon;

  return (
    <InputGroup className="h-12 pr-2 bg-secondary border-none rounded-sm has-[[data-slot=input-group-control]:focus-visible]:ring-foreground/10 has-[[data-slot=input-group-control]:focus-visible]:ring-1">
      <InputGroupInput
        {...props}
        disabled={disabled}
        type={visible ? "text" : "password"}
        placeholder={
          visible ? (visiblePlaceholder ?? placeholder) : placeholder
        }
      />
      <InputGroupAddon align="inline-end" className="p-0">
        <InputGroupButton
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={onToggleVisibility}
          className="size-11 text-text-muted hover:text-text"
        >
          <VisibilityIcon aria-hidden="true" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
