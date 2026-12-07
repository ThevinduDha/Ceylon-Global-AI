"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Button } from "@/components/ui/button";
import { navigationItems } from "@/features/landing/landing-content";
import { cn } from "@/lib/utils";
import { PlatformAccessDialog } from "./platform-access-dialog";

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-sm">
      <Container>
        <div className="flex min-h-18 items-center justify-between gap-2 lg:gap-4">
          <a href="#home" aria-label="Ceylon Global AI home" className="shrink-0 rounded-md" onClick={() => setMenuOpen(false)}>
            <BrandLogo className="text-sm sm:text-base" />
          </a>
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {navigationItems.map((item, index) => (
              <a key={item.href} href={item.href} aria-current={index === 0 ? "page" : undefined} className="whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground motion-control hover:bg-muted hover:text-foreground aria-[current=page]:text-primary lg:px-3">
                {item.label}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            <ThemeSwitcher compact />
            <div className="hidden items-center gap-1 md:flex">
              <PlatformAccessDialog action="login" label="Login" variant="ghost" />
              <PlatformAccessDialog action="register" label="Get Started" />
            </div>
            <Button type="button" size="icon" variant="ghost" className="md:hidden" aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} onClick={() => setMenuOpen((open) => !open)}>
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </Button>
          </div>
        </div>
        <div id="mobile-navigation" className={cn("border-t py-4 md:hidden", menuOpen ? "block" : "hidden")}>
          <nav aria-label="Mobile navigation" className="grid gap-1">
            {navigationItems.map((item, index) => (
              <a key={item.href} href={item.href} aria-current={index === 0 ? "page" : undefined} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground" onClick={() => setMenuOpen(false)}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-4">
            <PlatformAccessDialog action="login" label="Login" variant="outline" />
            <PlatformAccessDialog action="register" label="Get Started" />
          </div>
        </div>
      </Container>
    </header>
  );
}
