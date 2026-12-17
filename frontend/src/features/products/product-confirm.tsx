"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ProductConfirm({ open, onClose, onConfirm, title, description, label, destructive = false }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; label: string; destructive?: boolean;
}) {
  const t = useTranslations("ProductEditor");
  const cancel = useRef<HTMLButtonElement>(null);
  const actionClass = "min-h-11 max-w-full whitespace-normal wrap-anywhere text-center";
  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent initialFocus={cancel} showCloseButton={false} className="atelier-overlay max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border-t-2 border-t-accent p-5 wrap-anywhere sm:max-w-md">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <DialogFooter className="-mx-5 -mb-5 rounded-b-lg bg-card">
        <DialogClose render={<Button ref={cancel} type="button" variant="outline" className={actionClass} />}>{t("cancel")}</DialogClose>
        <Button type="button" variant={destructive ? "destructive" : "default"} className={actionClass} onClick={() => { onClose(); onConfirm(); }}>{label}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
