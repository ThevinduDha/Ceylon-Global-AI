"use client";

import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { Menu, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Button } from "@/components/ui/button";
import { navigationItems } from "@/features/landing/landing-content";
import { cn } from "@/lib/utils";
import { PlatformAccessDialog } from "./platform-access-dialog";

export function LandingHeader() {
  const t = useTranslations("Navigation");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);

  function dismissOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !menuOpen) return;

    event.preventDefault();
    setMenuOpen(false);
    menuToggle.current?.focus();
  }

  return (
    <header className="@container/landing-header sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-sm">
      <Container>
        <div className="flex min-h-18 items-center justify-between gap-2 @5xl/landing-header:gap-4">
          <a href="#home" aria-label={t("brandHome")} className="min-w-0 rounded-md" onClick={() => setMenuOpen(false)}>
            <BrandLogo className="text-sm sm:text-base" />
          </a>
          <nav aria-label={t("primary")} className="hidden items-center gap-1 @5xl/landing-header:flex">
            {navigationItems.map((item, index) => (
              <a key={item.href} href={item.href} aria-current={index === 0 ? "page" : undefined} className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground motion-control hover:bg-muted hover:text-foreground aria-[current=page]:text-primary @5xl/landing-header:px-3">
                {t(item.label)}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            <LanguageSwitcher />
            <ThemeSwitcher compact />
            <div className="hidden items-center gap-1 @5xl/landing-header:flex">
              <PlatformAccessDialog action="login" label={t("login")} variant="ghost" />
              <PlatformAccessDialog action="register" label={t("getStarted")} />
            </div>
            <Button ref={menuToggle} onKeyDown={dismissOnEscape} type="button" size="icon" variant="ghost" className="@5xl/landing-header:hidden" aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? t("close") : t("open")} onClick={() => setMenuOpen((open) => !open)}>
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
          </div>
        </div>
        <div id="mobile-navigation" onKeyDown={dismissOnEscape} className={cn("border-t py-4 @5xl/landing-header:hidden", menuOpen ? "block" : "hidden")}>
          <nav aria-label={t("mobile")} className="grid gap-1">
            {navigationItems.map((item, index) => (
              <a key={item.href} href={item.href} aria-current={index === 0 ? "page" : undefined} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground" onClick={() => setMenuOpen(false)}>
                {t(item.label)}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-4">
            <PlatformAccessDialog action="login" label={t("login")} variant="outline" />
            <PlatformAccessDialog action="register" label={t("getStarted")} />
          </div>
        </div>
      </Container>
    </header>
  );
}
