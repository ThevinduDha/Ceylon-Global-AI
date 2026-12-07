import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Card } from "@/components/ui/card";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  previewControls?: ReactNode;
};

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  previewControls,
}: AuthShellProps) {
  const t = useTranslations("Auth");
  const nav = useTranslations("Navigation");
  return (
    <main className="@container/auth min-h-dvh">
      <div className="min-h-dvh @5xl/auth:grid @5xl/auth:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="relative hidden overflow-hidden bg-brand-band px-10 py-12 text-brand-band-foreground [--ring:var(--accent)] @5xl/auth:flex @5xl/auth:flex-col @5xl/auth:justify-between @7xl/auth:px-16">
          <div
            aria-hidden="true"
            className="absolute -top-24 -right-24 size-80 rounded-full border border-accent/25"
          />
          <div
            aria-hidden="true"
            className="absolute -right-8 bottom-24 size-44 rounded-full border border-brand-band-foreground/10"
          />
          <BrandLogo className="relative text-lg" />
          <div className="relative max-w-lg py-16">
            <div className="mb-6 grid size-12 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Sparkles aria-hidden="true" className="size-6" />
            </div>
            <p className="text-sm font-semibold tracking-[0.16em] text-accent uppercase">
              {t("shell.eyebrow")}
            </p>
            <p className="mt-4 text-4xl leading-tight font-semibold tracking-tight @7xl/auth:text-5xl [&:is(:lang(si),:lang(ta))]:leading-[1.4]">
              {t("shell.title")}
            </p>
            <p className="mt-5 max-w-md text-base leading-7 text-brand-band-foreground/80">
              {t("shell.description")}
            </p>
          </div>
          <ul className="relative grid gap-3 text-sm text-brand-band-foreground/80">
            {["shell.readiness", "shell.accessible", "shell.artisans"].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <CheckCircle2 aria-hidden="true" className="size-4 text-accent" />
                {t(item)}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex min-h-dvh flex-col bg-background">
          <header className="flex min-h-18 items-center justify-between gap-1 border-b border-border/80 px-4 sm:gap-4 sm:px-6 @5xl/auth:px-10">
            <div className="min-w-0 @5xl/auth:hidden">
              <BrandLogo className="text-sm" />
            </div>
            <Link
              href="/"
              className="motion-control ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-center sm:px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="hidden size-4 sm:block" />
              {nav("backHome")}
            </Link>
            <LanguageSwitcher />
            <ThemeSwitcher compact />
          </header>

          <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12 @5xl/auth:px-10">
            <div className="w-full max-w-xl">
              {previewControls}
              <Card className="gap-0 rounded-2xl py-0 shadow-panel">
                <div className="border-b border-border px-5 py-6 sm:px-8 sm:py-8">
                  <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary">
                    <ShieldCheck aria-hidden="true" className="size-4" />
                    {eyebrow}
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {title}
                  </h1>
                  <p className="mt-3 max-w-lg leading-6 text-muted-foreground">
                    {description}
                  </p>
                </div>
                <div className="px-5 py-6 sm:px-8 sm:py-8">{children}</div>
              </Card>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
