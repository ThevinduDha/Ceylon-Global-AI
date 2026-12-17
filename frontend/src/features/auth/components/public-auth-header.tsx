import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";

export function PublicAuthHeader() {
  const nav = useTranslations("Navigation");
  return (
    <header className="border-b bg-card text-card-foreground">
      <Container className="flex min-h-19 max-w-[90rem] flex-wrap items-center justify-between gap-x-2 px-5 py-2 lg:px-12 xl:px-16">
        <Link href="/" aria-label={nav("backHome")} className="motion-control inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg hover:bg-muted">
          <ArrowLeft aria-hidden="true" className="hidden size-4 shrink-0 text-primary sm:block" />
          <BrandLogo editorial />
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <LanguageSwitcher />
          <ThemeSwitcher compact />
        </div>
      </Container>
    </header>
  );
}
