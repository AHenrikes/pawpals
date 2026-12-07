"use client";

import { Button } from "@repo/ui/button";
import {
  TypographyBlockquote,
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLarge,
  TypographyLead,
  TypographyList,
  TypographyMuted,
  TypographyP,
  TypographySmall,
  TypographyTable,
  TypographyXSmall,
} from "@repo/ui/typography";
import { ThemeSwitcher } from "@/components/navigations/ThemeSwitcher";
import { usePageTransition } from "@/components/transitions/PageTransitionProvider";
import { ArrowLeftIcon, UserIcon } from "lucide-react";

const buttons = [
  { label: "Default", variant: "default" },
  { label: "Primary", variant: "primary" },
  { label: "Secondary", variant: "secondary" },
  { label: "Accent", variant: "accent" },
  { label: "Outline", variant: "outline" },
  { label: "Ghost", variant: "ghost" },
  { label: "Destructive", variant: "destructive" },
  { label: "Link", variant: "link" },
  { label: "None", variant: "none" },
] as const;

const radius = [
  { label: "XS", className: "rounded-xs" },
  { label: "SM", className: "rounded-sm" },
  { label: "MD", className: "rounded-md" },
  { label: "Base", className: "rounded-base" },
  { label: "LG", className: "rounded-lg" },
  { label: "Full", className: "rounded-full" },
] as const;

const buttonSizes = [
  { label: "xs", size: "xs" },
  { label: "sm", size: "sm" },
  { label: "Default", size: "default" },
  { label: "lg", size: "lg" },
] as const;

const iconsSizes = [
  { label: "Icon xs", size: "icon-xs" },
  { label: "Icon sm", size: "icon-sm" },
  { label: "Icon", size: "icon" },
  { label: "Icon lg", size: "icon-lg" },
  { label: "Icon xl", size: "icon-xl" },
] as const;

export default function Components() {
  const { back } = usePageTransition();

  return (
    <main className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <section className="min-w-0 space-y-4 p-2 md:p-4">
        <div className="flex gap-4">
          <Button
            size={"icon"}
            variant={"outline"}
            onClick={back}
            className="rounded-full"
          >
            <ArrowLeftIcon />
          </Button>

          <TypographyH2>Buttons</TypographyH2>

          <ThemeSwitcher />
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {buttons.map(({ label, variant }) => (
              <Button key={label} variant={variant} className="w-full h-12">
                {label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
            {iconsSizes.map(({ label, size }) => (
              <div key={label} className="flex flex-col items-center w-full">
                <Button size={size} className="w-full">
                  <UserIcon />
                </Button>
                <span className="truncate">{label}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
            {buttonSizes.map(({ label, size }) => (
              <Button key={label} size={size}>
                {label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {radius.map(({ label, className }) => (
              <div
                key={label}
                className={`${className} grid min-h-12 place-items-center bg-primary text-primary-foreground`}
              >
                {label}
              </div>
            ))}
          </div>

          <div>
            <div className="gradientBG h-16 p-2">
              <div className="grid h-full place-content-center rounded-base bg-surface/60 backdrop-blur-blur">
                Backdrop blur
              </div>
            </div>
            <div className="flex h-16 items-center gap-4 rounded-base bg-accent px-4">
              <span
                aria-hidden="true"
                className="size-6 rounded-full bg-primary blur-xs"
              />
              Blur small
            </div>
            <div className="container bg-accent h-12">Container</div>
            <div className="glass-panel h-12 p-3">Glass panel</div>
            <div className="glass-control h-12 p-3">Glass control</div>
            <div className="settings-shell glass-panel h-12 p-3">
              Settings shell & Glass panel
            </div>
            <div className="settings-shell glass-control h-12 p-3">
              Settings shell & Glass controll
            </div>
          </div>
        </div>
      </section>

      <section className="min-w-0 space-y-4 p-2 h-[calc(100dvh-16px)] overflow-y-scroll scrollbar-hide md:p-4">
        <TypographyH2>Typography</TypographyH2>

        <div className="flex flex-col">
          <p className="font-display">Font display: ABCDabcd1234</p>
          <p className="font-body">Font body: ABCDabcd1234</p>

          <TypographyH1>H1</TypographyH1>
          <TypographyH2>H2</TypographyH2>
          <TypographyH3>H3</TypographyH3>
          <TypographyH4>H4</TypographyH4>
          <TypographyP>P</TypographyP>

          <TypographyBlockquote>Block quote</TypographyBlockquote>
          <TypographyList>List</TypographyList>
          <TypographyInlineCode>Inline code</TypographyInlineCode>
          <TypographyLead>Lead</TypographyLead>

          <TypographyLarge>Large</TypographyLarge>
          <TypographySmall>Small</TypographySmall>
          <TypographyXSmall>Xsmall</TypographyXSmall>

          <TypographyMuted>Muted</TypographyMuted>
          <TypographyTable>
            <thead>
              <tr>
                <th scope="col" className="text-start">
                  Table header
                </th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td>Table body</td>
              </tr>
            </tbody>
          </TypographyTable>

          <p className="text-headline">Color: headline</p>
          <p className="text-text">Color: text</p>
          <p className="text-text-primary">Color: primary</p>
          <p className="text-text-secondary">Color: secondary</p>
          <p className="text-text-destructive">Color: destructive</p>
          <p className="text-text-muted">Color: muted</p>

          <div className="space-y-2 pt-4">
            <TypographyH3>Custom text utilities</TypographyH3>
            <p className="text-display-lg">Display large</p>
            <p className="text-headline-md">Headline medium</p>
            <p className="text-title-md">Title medium</p>
            <p className="text-body-lg">Body large</p>
            <p className="text-label-md">Label medium</p>
          </div>
        </div>
      </section>

      <section className="min-w-0 space-y-4 p-2 md:p-4">
        <TypographyH2>Colors</TypographyH2>

        <div className="flex flex-col h-[calc(100dvh-84px)] gap-12 overflow-y-scroll scrollbar-hide">
          <div>
            <TypographySmall>Backgrounds</TypographySmall>
            <div className="grid place-content-center h-20 bg-background text-foreground">
              <TypographyP>Background</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-foreground text-background">
              <TypographyP>Foreground</TypographyP>
            </div>
          </div>

          <div>
            <TypographySmall>Primary</TypographySmall>
            <div className="grid place-content-center h-20 bg-primary text-primary-foreground">
              <TypographyP>Primary</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-primary-dim text-primary-foreground">
              <TypographyP>Primary dim</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-primary-foreground text-primary">
              <TypographyP>Primary foreground</TypographyP>
            </div>
          </div>

          <div>
            <TypographySmall>Secondary</TypographySmall>
            <div className="grid place-content-center h-20 bg-secondary text-secondary-foreground">
              <TypographyP>Secondary</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-secondary-dim text-secondary-foreground">
              <TypographyP>Secondary dim</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-secondary-foreground text-secondary">
              <TypographyP>Secondary foreground</TypographyP>
            </div>
          </div>

          <div>
            <TypographySmall>Surface</TypographySmall>
            <div className="grid place-content-center h-20 bg-surface text-foreground">
              <TypographyP>Surface</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-surface-low text-foreground">
              <TypographyP>Surface low</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-surface-container-low text-foreground">
              <TypographyP>Surface container low</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-surface-container-highest text-foreground">
              <TypographyP>Surface container highest</TypographyP>
            </div>
          </div>

          <div>
            <TypographySmall>Accent & Card & Popover & Muted</TypographySmall>
            <div className="grid place-content-center h-20 bg-accent text-accent-foreground">
              <TypographyP>Accent</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-accent-foreground text-background">
              <TypographyP>Accent foreground</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-card text-card-foreground">
              <TypographyP>Card</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-card-foreground text-card">
              <TypographyP>Card foreground</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-popover text-popover-foreground">
              <TypographyP>Popover</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-popover-foreground text-popover">
              <TypographyP>Popover foreground</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-muted text-foreground">
              <TypographyP>Muted</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-muted-foreground text-background">
              <TypographyP>Muted foreground</TypographyP>
            </div>
          </div>

          <div>
            <TypographySmall>ETC</TypographySmall>
            <div className="gradientBG grid place-content-center h-20 text-foreground">
              <TypographyP>Gradient background</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-destructive text-white">
              <TypographyP>Destructive</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-input text-foreground">
              <TypographyP>Input</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-border text-black dark:text-white">
              <TypographyP>Border</TypographyP>
            </div>
            <div className="grid place-content-center h-20 bg-ring text-white dark:text-primary-foreground">
              <TypographyP>Ring</TypographyP>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
