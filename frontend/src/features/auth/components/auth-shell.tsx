import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Card } from "@/components/ui/card";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  previewControls?: ReactNode;
};

const reassuranceItems = [
  "A guided export-readiness workspace",
  "An accessible account experience",
  "Designed for Sri Lankan craft businesses",
];

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  previewControls,
}: AuthShellProps) {
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[minmax(20rem,0.9fr)_minmax(32rem,1.1fr)]">
      <section className="relative hidden overflow-hidden bg-brand-band px-10 py-12 text-brand-band-foreground [--ring:var(--accent)] lg:flex lg:flex-col lg:justify-between xl:px-16">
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
            From local craft to global opportunity
          </p>
          <h2 className="mt-4 text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">
            Build your export journey with clarity.
          </h2>
          <p className="mt-5 max-w-md text-base leading-7 text-brand-band-foreground/80">
            A focused workspace for Sri Lankan artisans to present their work,
            understand new markets, and prepare for international growth.
          </p>
        </div>
        <ul className="relative grid gap-3 text-sm text-brand-band-foreground/80">
          {reassuranceItems.map((item) => (
            <li key={item} className="flex items-center gap-3">
              <CheckCircle2 aria-hidden="true" className="size-4 text-accent" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex min-h-dvh flex-col bg-background">
        <header className="flex min-h-18 items-center justify-between gap-2 border-b border-border/80 px-4 sm:gap-4 sm:px-6 lg:px-10">
          <div className="lg:hidden">
            <BrandLogo className="text-sm" />
          </div>
          <Link
            href="/"
            className="motion-control ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="hidden size-4 sm:block" />
            Back to home
          </Link>
          <ThemeSwitcher compact />
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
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
    </main>
  );
}
