"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type PlatformAccessDialogProps = {
  action: "login" | "register";
  label: string;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  showArrow?: boolean;
};

export function PlatformAccessDialog({ action, label, className, variant = "default", showArrow = false }: PlatformAccessDialogProps) {
  const route = action === "login" ? "/login" : "/register";
  const title = action === "login" ? "Login is coming soon" : "Registration is coming soon";

  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant={variant} className={cn("cursor-pointer", className)} />}>
        {label}
        {showArrow && <ArrowRight aria-hidden="true" />}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="pr-9">
          <div className="mb-1 grid size-10 place-items-center rounded-lg bg-secondary text-primary">
            <LockKeyhole aria-hidden="true" className="size-5" />
          </div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            The <code className="font-medium text-foreground">{route}</code> interface is planned for the next development step and is not available in this landing-page release.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
