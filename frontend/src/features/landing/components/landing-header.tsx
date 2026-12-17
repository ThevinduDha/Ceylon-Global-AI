"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from "react";
import { Container } from "@/components/layout/container";
import { HeritageLockup } from "./heritage-lockup";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Button } from "@/components/ui/button";
import { navigationItems } from "@/features/landing/landing-content";
import { cn } from "@/lib/utils";
import { PlatformAccessDialog } from "./platform-access-dialog";

function subscribeToFragment(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function SectionLinks({ fragment, compact = false, onClick }: {
  fragment: string;
  compact?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const t = useTranslations("Navigation");

  return (
    <ul className={compact ? "grid gap-1" : "flex items-center gap-1"}>
      {navigationItems.map(({ href, label }) => (
        <li key={href}>
          <a
            href={href}
            aria-current={fragment === href ? "location" : undefined}
            className={cn(
              "motion-control flex min-h-11 items-center rounded-sm px-3 py-2 text-sm/relaxed font-medium text-muted-foreground underline-offset-8 decoration-accent hover:bg-muted hover:text-foreground hover:underline focus-visible:underline aria-[current=location]:bg-secondary aria-[current=location]:text-secondary-foreground aria-[current=location]:underline",
              !compact && "whitespace-nowrap @7xl/landing-header:px-4",
            )}
            onClick={onClick}
          >
            {t(label)}
          </a>
        </li>
      ))}
    </ul>
  );
}

function AccountLinks({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("Navigation");

  return (
    <>
      <PlatformAccessDialog action="login" label={t("signIn")} variant="outline" className="heritage-outline" onNavigate={onNavigate} />
      <PlatformAccessDialog action="register" label={t("getStarted")} className="px-4 font-semibold" onNavigate={onNavigate} />
    </>
  );
}

export function LandingHeader() {
  const t = useTranslations("Navigation");
  const fragment = useSyncExternalStore(subscribeToFragment, () => window.location.hash || "#home", () => "#home");
  const [menuOpen, setMenuOpen] = useState(false);
  const brandLink = useRef<HTMLAnchorElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const mobilePanel = useRef<HTMLDivElement>(null);
  const desktopNavigation = useRef<HTMLElement>(null);
  const desktopAccount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const toggle = menuToggle.current;
    if (!toggle || typeof ResizeObserver === "undefined") return;

    let compact = toggle.getClientRects().length > 0;
    let lastFocused = document.activeElement;

    function rememberFocus(event: FocusEvent) {
      if (event.target instanceof HTMLElement) lastFocused = event.target;
    }

    // Observe the CSS breakpoint through the toggle so the same rule governs text resizing.
    const observer = new ResizeObserver(() => {
      const nowCompact = toggle.getClientRects().length > 0;
      if (nowCompact === compact) return;
      compact = nowCompact;

      const focused = document.activeElement === document.body ? lastFocused : document.activeElement;
      if (nowCompact) {
        if (desktopNavigation.current?.contains(focused) || desktopAccount.current?.contains(focused)) {
          toggle.focus({ preventScroll: true });
        }
      } else {
        if (focused === toggle || mobilePanel.current?.contains(focused)) {
          brandLink.current?.focus({ preventScroll: true });
        }
        setMenuOpen(false);
      }
    });

    observer.observe(toggle);
    document.addEventListener("focusin", rememberFocus);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", rememberFocus);
    };
  }, []);

  function closeMenu() {
    setMenuOpen(false);
  }

  function followSection(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    closeMenu();
  }

  function dismissOnEscape(event: KeyboardEvent<HTMLElement>) {
    // The language and appearance popups handle Escape inside their own portals.
    if (event.key !== "Escape" || !menuOpen || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;

    event.preventDefault();
    closeMenu();
    menuToggle.current?.focus();
  }

  return (
    <header className="landing-first-paint @container/landing-header heritage-header landing-palette relative z-10 border-b" onKeyDown={dismissOnEscape}>
      <Container className="max-w-[120rem] px-4 sm:px-7 2xl:px-12">
        <div className="flex min-h-19 flex-wrap items-center justify-between gap-x-2 gap-y-2 py-3 @min-[76rem]/landing-header:flex-nowrap">
          <a ref={brandLink} href="#home" aria-label={t("brandHome")} className="inline-flex min-h-11 min-w-0 items-center justify-self-start rounded-lg" onClick={followSection}>
            <HeritageLockup />
          </a>

          <p className="heritage-tagline">{t("heritageTagline")}</p>
          <nav ref={desktopNavigation} aria-label={t("primary")} className="heritage-desktop-nav hidden @min-[76rem]/landing-header:block">
            <SectionLinks fragment={fragment} />
          </nav>

          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-0.5 @min-[76rem]/landing-header:flex-nowrap">
            <LanguageSwitcher />
            <ThemeSwitcher compact />
            <div ref={desktopAccount} className="heritage-desktop-account ml-2 hidden items-center gap-1 border-s ps-2 @min-[76rem]/landing-header:flex @7xl/landing-header:ml-3 @7xl/landing-header:gap-2 @7xl/landing-header:ps-3">
              <AccountLinks />
            </div>
            <Button
              ref={menuToggle}
              type="button"
              size="icon"
              variant="outline"
              className="ms-1.5 rounded-sm @min-[76rem]/landing-header:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              aria-label={menuOpen ? t("close") : t("open")}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
          </div>
        </div>

        <div
          ref={mobilePanel}
          id="mobile-navigation"
          className={cn(
            "border-t border-t-accent pt-2 pb-4 @min-[76rem]/landing-header:hidden",
            menuOpen ? "motion-safe:animate-in motion-safe:slide-in-from-top-1 motion-safe:duration-300" : "hidden",
          )}
        >
          <nav aria-label={t("mobile")}>
            <SectionLinks fragment={fragment} compact onClick={followSection} />
          </nav>
          <div className="mt-2 grid gap-2 border-t pt-3 @min-[26rem]/landing-header:grid-cols-2">
            <AccountLinks onNavigate={closeMenu} />
          </div>
        </div>
      </Container>
    </header>
  );
}
