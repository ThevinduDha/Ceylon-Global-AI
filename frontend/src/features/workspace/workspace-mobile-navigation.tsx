"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const desktop = "(min-width: 64rem)";

export function WorkspaceMobileNavigation({ title, children, atelier = false }: { title: string; children: ReactNode; atelier?: boolean }) {
  const t = useTranslations("Navigation");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(desktop);
    function closeOnDesktop({ matches }: MediaQueryListEvent) {
      if (matches) setOpen(false);
    }
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  function closeOnNavigation(event: MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("nav a[href]")) setOpen(false);
  }

  return (
    <div className="lg:hidden">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button variant="ghost" size="icon" />} aria-label={t("open")}>
          <Menu aria-hidden="true" />
        </DialogTrigger>
        <DialogPortal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/45 motion-safe:transition-opacity motion-safe:duration-(--motion-overlay) motion-safe:data-starting-style:opacity-0 motion-safe:data-ending-style:opacity-0" />
          <DialogPrimitive.Popup
            finalFocus={() => window.matchMedia(desktop).matches
              ? document.querySelector<HTMLElement>("#workspace-sidebar [aria-current=page]") ?? document.getElementById("workspace-content")
              : true}
            className={cn("fixed inset-y-0 start-0 z-50 flex w-[min(calc(100%-1.5rem),24rem)] flex-col border-e bg-card text-card-foreground outline-none motion-safe:transition-transform motion-safe:duration-(--motion-overlay) motion-safe:ease-(--ease-out-refined) motion-safe:data-starting-style:-translate-x-full motion-safe:data-ending-style:-translate-x-full",
              atelier && "atelier-overlay atelier-chrome w-[min(calc(100%-1.5rem),20rem)]")}
          >
            <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
              <DialogTitle className="min-w-0 wrap-anywhere">{title}</DialogTitle>
              <DialogClose render={<Button variant="ghost" size="icon" />} aria-label={t("close")}>
                <X aria-hidden="true" />
              </DialogClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4" onClick={closeOnNavigation}>
              {children}
            </div>
          </DialogPrimitive.Popup>
        </DialogPortal>
      </Dialog>
    </div>
  );
}
