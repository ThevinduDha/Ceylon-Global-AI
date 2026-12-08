import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import "@/features/products/product-atelier.css";
import "./showcase.css";

export async function ShowcaseShell({ business, children }: { business?: string; children: ReactNode }) {
  const t = await getTranslations("Showcase");
  return <div className="product-atelier showcase-shell">
    <header className="border-b">
      <div className="showcase-container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 sm:py-5">
        <p className="atelier-display showcase-brand min-w-0 wrap-anywhere">{business ?? t("platform")}</p>
        <div className="flex shrink-0 gap-1"><LanguageSwitcher /><ThemeSwitcher compact /></div>
      </div>
    </header>
    <main className="showcase-container">{children}</main>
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
  return <ShowcaseShell>
    <div className="min-h-[50svh] max-w-2xl space-y-4 py-14 sm:py-24">
      <h1 className="atelier-display text-3xl/tight sm:text-5xl">{t("unavailable")}</h1>
      <p className="text-muted-foreground">{t(temporary ? "temporarilyUnavailable" : "unavailableHelp")}</p>
    </div>
  </ShowcaseShell>;
}
