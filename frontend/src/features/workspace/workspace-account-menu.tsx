"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronDown, CircleUserRound, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

export function WorkspaceAccountMenu({ name, label, accountLabel, accountHref, action }: {
  name: string;
  label: string;
  accountLabel: string;
  accountHref?: string;
  action?: ReactNode;
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        render={<Button variant="ghost" size="icon" />}
        aria-label={label}
        className="gap-1.5 xl:h-auto xl:min-h-11 xl:w-auto xl:px-2"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
          <UserRound aria-hidden="true" />
        </span>
        <span className="hidden max-w-40 truncate text-start xl:inline">{name}</span>
        <ChevronDown aria-hidden="true" className="hidden size-3.5 xl:inline" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} collisionPadding={12} className="z-50">
          <Menu.Popup
            aria-label={label}
            className="w-[min(16rem,calc(100vw-1.5rem))] origin-(--transform-origin) rounded-lg border bg-popover p-1 text-popover-foreground shadow-md motion-safe:transition-[opacity,scale] motion-safe:duration-(--motion-overlay) motion-safe:ease-(--ease-out-refined) motion-safe:data-starting-style:scale-95 motion-safe:data-starting-style:opacity-0 motion-safe:data-ending-style:scale-95 motion-safe:data-ending-style:opacity-0"
          >
            <p className="border-b px-3 py-2 text-sm font-semibold wrap-anywhere">{name}</p>
            {accountHref && <Menu.LinkItem
              closeOnClick
              render={<Link href={accountHref} prefetch={false} />}
              className="flex min-h-11 items-center gap-2 rounded-md px-3 py-1.5 text-sm wrap-anywhere outline-none data-highlighted:bg-muted data-highlighted:outline-2 data-highlighted:-outline-offset-2 data-highlighted:outline-ring"
            >
              <CircleUserRound aria-hidden="true" className="size-4 shrink-0" />
              {accountLabel}
            </Menu.LinkItem>}
            {action}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
