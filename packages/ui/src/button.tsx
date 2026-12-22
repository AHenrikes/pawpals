import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";

import { cn } from "./lib/utils";

const buttonVariants = cva(
  "cursor-pointer group/button inline-flex min-w-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all duration-250 outline-hidden select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-surface text-foreground hover:bg-secondary hover:border-secondary",
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-dim hover:border-primary-dim",
        secondary:
          "bg-foreground/95 text-background hover:bg-foreground hover:border-foreground",
        accent:
          "bg-accent/95 text-accent-foreground hover:bg-accent hover:border-accent",
        outline: "border-border/60 hover:border-border hover:bg-surface",
        ghost:
          "hover:bg-surface hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-destructive/95 text-white hover:bg-destructive hover:border-destructive",
        link: "text-foreground underline-offset-4 hover:underline",
        none: "",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-7 gap-1 px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1 px-3 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        "icon-xs":
          "size-8 shrink-0 pointer-coarse:size-11 in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm":
          "size-9 shrink-0 pointer-coarse:size-11 in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-4",
        icon: "size-10 shrink-0 pointer-coarse:size-11 [&_svg:not([class*='size-'])]:size-5",
        "icon-lg": "size-11 shrink-0 [&_svg:not([class*='size-'])]:size-6",
        "icon-xl": "size-12 shrink-0 [&_svg:not([class*='size-'])]:size-7",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  pending = false,
  pendingLabel,
  disabled,
  "aria-busy": ariaBusy,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    pending?: boolean;
    pendingLabel?: string;
  }) {
  const Comp = asChild ? Slot : "button";
  const isPending = !asChild && pending;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={isPending || disabled}
      aria-busy={isPending || ariaBusy}
      {...props}
    >
      {!asChild && pendingLabel ? (
        <span className="inline-grid min-w-0 gap-[inherit]">
          <span
            className={cn(
              "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit]",
              isPending && "invisible",
            )}
          >
            {children}
          </span>
          <span
            className={cn(
              "col-start-1 row-start-1 self-center",
              !isPending && "invisible",
            )}
          >
            {pendingLabel}
          </span>
        </span>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
