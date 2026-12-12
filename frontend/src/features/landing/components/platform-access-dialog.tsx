import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PlatformAccessDialogProps = {
  action: "login" | "register";
  label: string;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  showArrow?: boolean;
  onNavigate?: () => void;
};

export function PlatformAccessDialog({ action, label, className, variant = "default", showArrow = false, onNavigate }: PlatformAccessDialogProps) {
  return <Link href={action === "login" ? "/login" : "/register"} onNavigate={onNavigate} className={cn(buttonVariants({ variant }), "min-w-0 whitespace-normal py-2 text-center", className)}>
    {label}
    {showArrow && <ArrowRight aria-hidden="true"
      className="motion-safe:transition-transform motion-safe:duration-(--motion-hover) motion-safe:group-hover/button:translate-x-0.5" />}
  </Link>;
}
