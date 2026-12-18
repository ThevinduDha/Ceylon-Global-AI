"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ShareLink({ href, kind }: { href: string; kind: "showcase" | "product" }) {
  const t = useTranslations("Enhancements");
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  async function share() {
    const url = new URL(href, window.location.origin).href;
    setBusy(true);
    setStatus("");
    setManual("");
    try {
      if (navigator.share) {
        try {
          await navigator.share({ url });
          setStatus(t("shared"));
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      await navigator.clipboard.writeText(url);
      setStatus(t("copied"));
    } catch {
      setManual(url);
      setStatus(t("manual"));
    } finally {
      setBusy(false);
    }
  }
  return <div className="min-w-0 max-w-full space-y-1">
    <Button type="button" variant="outline" disabled={busy} onClick={() => void share()} className="min-h-11 max-w-full whitespace-normal">
      <Share2 aria-hidden="true" />{t(kind === "product" ? "shareProduct" : "shareShowcase")}
    </Button>
    <p role="status" className="text-sm text-muted-foreground empty:hidden">{status}</p>
    {manual && <input className="w-full rounded-md border bg-background p-2 text-sm" aria-label={t("publicLink")} value={manual} readOnly onFocus={event => event.currentTarget.select()} />}
  </div>;
}
