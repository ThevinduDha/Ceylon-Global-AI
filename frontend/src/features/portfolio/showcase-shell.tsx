import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/shared/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import "@/features/products/product-atelier.css";
import "./showcase.css";

export async function ShowcaseShell({ business, directory = false, children }: {
  business?: string; directory?: boolean; children: ReactNode;
}) {
  const [t, navigation, accessibility, directoryMessages] = await Promise.all([
    getTranslations("Showcase"), getTranslations("Navigation"), getTranslations("Accessibility"), getTranslations("Directory"),
  ]);
  return <div className="product-atelier showcase-shell premium-surface" data-premium-actor="buyer">
    <a href="#public-content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-background focus:p-3">{accessibility("skip")}</a>
    <header className="showcase-header">
      <div className="showcase-container flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3 sm:py-4">
        <Link href="/" prefetch={false} aria-label={navigation("brandHome")} className="showcase-link inline-flex min-h-11 items-center">
          <BrandLogo editorial />
        </Link>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <nav aria-label={navigation("primary")} className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {!directory && <Link href="/artisans" className="showcase-link inline-flex min-h-11 items-center text-sm font-semibold text-primary">
              {directoryMessages("title")}
            </Link>}
            <Link href="/portals" className="showcase-link inline-flex min-h-11 items-center text-sm font-semibold text-primary">
              {navigation("signIn")}
            </Link>
          </nav>
          <div className="flex gap-1"><LanguageSwitcher /><ThemeSwitcher compact /></div>
        </div>
      </div>
    </header>
    <main id="public-content" tabIndex={-1} className="showcase-container">{children}</main>
    <footer className="border-t">
      <div className="showcase-container flex flex-wrap items-baseline justify-between gap-3 py-6 text-sm text-muted-foreground">
        {business && <p className="font-medium text-foreground wrap-anywhere">{business}</p>}
        <p>{t("attribution")}</p>
      </div>
    </footer>
  </div>;
}

export async function ShowcaseUnavailable({ temporary }: { temporary?: boolean }) {
  const t = await getTranslations("Showcase");
  const directory = await getTranslations("Directory");
  return <ShowcaseShell>
    <div className="min-h-[50svh] max-w-2xl space-y-4 py-14 sm:py-24">
      <h1 className="atelier-display text-3xl/tight sm:text-5xl">{t("unavailable")}</h1>
      <section className="workspace-panel space-y-4 p-5">
        <p role="status" className="text-muted-foreground">{t(temporary ? "temporarilyUnavailable" : "unavailableHelp")}</p>
        <Link href="/artisans" className={buttonVariants({ variant: "outline" })}>{directory("title")}</Link>
      </section>
    </div>
  </ShowcaseShell>;
}
