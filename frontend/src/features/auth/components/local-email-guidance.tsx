"use client";

import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";

export function LocalEmailGuidance({ recovery = false }: { recovery?: boolean }) {
  const t = useTranslations("Auth.localInbox");

  return (
    <aside className="space-y-3 rounded-md border bg-card p-3 text-sm/relaxed">
      <p>{t(recovery ? "recovery" : "verification")}</p>
      <a
        href="http://127.0.0.1:54324"
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "outline", className: "h-auto min-h-11" })}
      >
        {t("open")} <ExternalLink aria-hidden="true" />
        <span className="sr-only"> {t("newTab")}</span>
      </a>
    </aside>
  );
}
