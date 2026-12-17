import { useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import type { FormError } from "@/features/auth/types/auth";

function focusFeedback(node: HTMLDivElement | null) {
  node?.focus();
}

export function FormErrorAlert({ error }: { error: FormError }) {
  const t = useTranslations("Auth");
  const key = error.detail ?? error.code;
  const retryText =
    error.code === "rate_limited" && error.retryAfterSeconds
      ? t("retryIn", { seconds: error.retryAfterSeconds })
      : "";

  return (
    <Alert variant="destructive" className="gap-y-1 px-3.5 py-3">
      <AlertCircle aria-hidden="true" />
      <AlertTitle>{t("errorTitle")}</AlertTitle>
      <AlertDescription>
        {t.has(`errors.${key}`) ? t(`errors.${key}`) : t("errors.service_unavailable")}
        {retryText && <> {retryText}</>}
      </AlertDescription>
    </Alert>
  );
}

export function SuccessPanel({
  title,
  children,
  focusOnMount = false,
}: {
  title: string;
  children: React.ReactNode;
  focusOnMount?: boolean;
}) {
  return (
    <Alert variant="success" role="status" aria-live="polite" className="gap-y-1 px-3.5 py-3"
      ref={focusOnMount ? focusFeedback : undefined} tabIndex={focusOnMount ? -1 : undefined}>
      <CheckCircle2 aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

export function InformationPanel({ children, focusOnMount = false }: { children: React.ReactNode; focusOnMount?: boolean }) {
  return (
    <Alert variant="information" role="status" aria-live="polite" className="gap-y-1 px-3.5 py-3"
      ref={focusOnMount ? focusFeedback : undefined} tabIndex={focusOnMount ? -1 : undefined}>
      <Info aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
