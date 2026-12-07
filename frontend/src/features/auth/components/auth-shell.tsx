import { ArrowLeft } from "lucide-react";
import { getImageProps } from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import craftsmanship from "../../../../public/images/brand/artisan-craftsmanship.webp";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  previewControls?: ReactNode;
};

const desktopMedia = "(min-width: 64rem)";
const transparentPixel = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function AuthShell({ eyebrow, title, description, children, previewControls }: AuthShellProps) {
  const t = useTranslations("Auth.shell");
  const nav = useTranslations("Navigation");
  const { props: image } = getImageProps({
    src: craftsmanship,
    alt: t("imageAlt"),
    sizes: "(min-width: 1440px) 576px, calc(49vw - 64px)",
    loading: "lazy",
  });
  const { srcSet, sizes, ...fallbackImage } = image;

  return (
    <div className="auth-first-paint @container/auth flex min-h-dvh flex-col bg-background">
      <header className="border-b bg-card">
        <Container className="flex min-h-18 max-w-[90rem] flex-wrap items-center justify-between gap-x-2 py-2">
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

      <main aria-labelledby="auth-heading" className="mx-auto grid w-full max-w-[90rem] flex-1 @5xl/auth:grid-cols-[minmax(0,1fr)_minmax(0,0.96fr)]">
        <div className="flex min-w-0 justify-center px-4 py-8 sm:px-8 sm:py-12 @5xl/auth:px-10">
          <div className="w-full min-w-0 max-w-[29rem] self-center">
            {previewControls}
            <div className="mb-6 space-y-3 border-b pb-5 sm:mb-7">
              <p className="flex items-center gap-2.5 text-sm font-semibold text-primary">
                <span aria-hidden="true" className="h-0.5 w-5 shrink-0 bg-accent" />
                {eyebrow}
              </p>
              <h1 id="auth-heading" className="text-3xl/tight font-semibold tracking-tight wrap-anywhere sm:text-4xl/tight">{title}</h1>
              <p className="max-w-prose text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{description}</p>
            </div>
            {children}
          </div>
        </div>

        <aside aria-labelledby="auth-story" className="hidden min-w-0 items-center justify-center bg-brand-band px-8 py-10 text-brand-band-foreground @5xl/auth:flex @7xl/auth:p-12">
          <div className="w-full max-w-xl">
            <figure>
              <picture className="block aspect-[16/10] overflow-hidden rounded-xl bg-brand-band">
                <source media={desktopMedia} srcSet={srcSet} sizes={sizes} />
                {/* Next.js supplies the optimized source. The tiny fallback keeps mobile from fetching the photo. */}
                <img {...fallbackImage} alt={fallbackImage.alt} src={transparentPixel} className="h-full w-full object-cover object-[56%_54%]" />
              </picture>
              <figcaption className="mt-2 text-xs/relaxed text-brand-band-foreground/85">{t("imageDisclosure")}</figcaption>
            </figure>
            <div className="mt-6 space-y-3 border-s-2 border-accent ps-4 sm:ps-5">
              <h2 id="auth-story" className="text-2xl/tight font-semibold tracking-tight wrap-anywhere @7xl/auth:text-3xl/tight">{t("title")}</h2>
              <p className="max-w-prose text-sm/relaxed text-brand-band-foreground/90 sm:text-base/relaxed">{t("description")}</p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
