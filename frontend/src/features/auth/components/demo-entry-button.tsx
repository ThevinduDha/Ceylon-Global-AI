"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { isAccountDestination } from "../account-destination";
import type { FormError } from "../types/auth";
import { FormErrorAlert } from "./form-feedback";
import { submit } from "./live-auth";

const subscribe = () => () => {};

export function DemoEntryButton({ portal, label, accessibleLabel }: {
  portal: "artisan" | "buyer" | "operator"; label: string; accessibleLabel?: string;
}) {
  const t = useTranslations("Auth");
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError>();
  async function enter() {
    setPending(true);
    setError(undefined);
    const result = await submit<{ portal: typeof portal }, { destination: unknown }>("login_demo_actor", { portal });
    if (result?.status === "success" && isAccountDestination(result.result?.destination)) {
      window.location.replace(result.result.destination);
      return;
    }
    setError(result?.status === "error" && result.formError ? result.formError : { code: "service_unavailable" });
    setPending(false);
  }
  return <div className="grid gap-2">
    <Button type="button" variant="outline" className="w-full justify-between px-4" disabled={!ready} loading={pending}
      aria-label={pending ? t("signingIn") : accessibleLabel} onClick={() => void enter()}>
      {pending ? t("signingIn") : label}{!pending && <ArrowRight aria-hidden="true" />}
    </Button>
    {error && <FormErrorAlert error={error} />}
  </div>;
}
