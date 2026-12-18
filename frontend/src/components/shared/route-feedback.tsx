import { ArrowLeft, CircleAlert, Compass, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Button, buttonVariants } from "@/components/ui/button";
import { PublicAuthHeader } from "@/features/auth/components/public-auth-header";

export function RouteFeedback({ retry }: { retry?: () => void }) {
  const t = useTranslations("Common");
  const nav = useTranslations("Navigation");
  const Icon = retry ? CircleAlert : Compass;

  return <div className="premium-surface flex min-h-dvh flex-col">
    <PublicAuthHeader />
    <main className="grid flex-1 place-items-center py-9 sm:py-16">
      <Container className="max-w-2xl">
        <section aria-labelledby="route-feedback-title" className="space-y-5 rounded-xl border bg-card p-6 shadow-panel sm:p-9">
          <span className="gradient-icon" aria-hidden="true"><Icon className="size-5" /></span>
          <div className="space-y-2" role={retry ? "alert" : undefined}>
            <h1 id="route-feedback-title" className="premium-display">{t(retry ? "error" : "pageMissing")}</h1>
            <p className="text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t(retry ? "tryAgain" : "pageMissingHelp")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {retry && <Button onClick={retry}><RotateCcw aria-hidden="true" />{t("retry")}</Button>}
            <Link href="/" className={buttonVariants({ variant: retry ? "outline" : "default" })}>
              <ArrowLeft aria-hidden="true" />{nav("backHome")}
            </Link>
            {!retry && <Link href="/portals" className={buttonVariants({ variant: "outline" })}>{nav("signIn")}</Link>}
          </div>
        </section>
      </Container>
    </main>
  </div>;
}
