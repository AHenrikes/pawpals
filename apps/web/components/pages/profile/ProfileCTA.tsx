"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Button } from "@repo/ui/button";
import { EllipsisVerticalIcon } from "lucide-react";
import { toast } from "@repo/ui/sonner";

export default function ProfileCTA() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size={"icon"}
          variant={"outline"}
          aria-label="Profile actions"
          className="p-1.5 text-text-muted hover:text-text"
        >
          <EllipsisVerticalIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="p-0 rounded-sm">
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => {
              void (async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  toast.success("Profile link copied");
                } catch {
                  toast.error(
                    "Could not copy the link. Copy it from your address bar.",
                  );
                }
              })();
            }}
          >
            Copy profile link
          </DropdownMenuItem>
          <DropdownMenuItem disabled className="min-h-11">
            Block — not available yet
          </DropdownMenuItem>
          <DropdownMenuItem disabled className="min-h-11">
            Report — not available yet
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
