"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import type { SavedItem } from "./actor-contract";
import { changeBuyerSave } from "./buyer-save-action";

export function BuyerSave({ kind, target, saved, name }: Pick<SavedItem, "kind" | "target"> & { saved: boolean; name?: string }) {
  const t = useTranslations("ActorDashboard");
  const [result, submit, pending] = useActionState(changeBuyerSave.bind(null, kind, target, !saved), "idle");
  const label = t(saved ? "remove" : "save");
  return <form action={submit} className="min-w-0">
    <Button type="submit" variant="outline" loading={pending} className="min-h-11 max-w-full whitespace-normal"
      aria-label={name ? `${label} · ${name}` : label}>
      {saved ? <BookmarkCheck aria-hidden="true" /> : <Bookmark aria-hidden="true" />}{label}
    </Button>
    {result !== "idle" && <p role={result === "error" ? "alert" : "status"} className="mt-2 text-sm text-muted-foreground">
      {t(`saveFeedback.${result}`)}
    </p>}
  </form>;
}
