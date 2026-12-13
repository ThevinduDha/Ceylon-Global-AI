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
    sizes: "(min-width: 1440px) 700px, 49vw",
    loading: "lazy",
  });
  const { srcSet, sizes, ...fallbackImage } = image;

  return (
    <div className="auth-first-paint @container/auth flex min-h-dvh flex-col bg-background">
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

      <main aria-labelledby="auth-heading" className="mx-auto grid w-full max-w-[90rem] flex-1 @5xl/auth:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 justify-center px-5 py-9 sm:px-8 sm:py-12 @5xl/auth:px-10">
          <div className="w-full min-w-0 max-w-[31rem] self-center border-t-2 border-t-accent pt-6 sm:border sm:bg-card sm:p-8 sm:shadow-panel">
            {previewControls}
            <div className="mb-6 space-y-3 border-b pb-5 sm:mb-7">
              <p className="flex items-center gap-2.5 text-sm font-semibold text-primary">
                {eyebrow}
              </p>
              <h1 id="auth-heading" className="type-page wrap-anywhere">{title}</h1>
              <p className="max-w-prose text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{description}</p>
            </div>
            {children}
          </div>
        </div>

        <aside aria-labelledby="auth-story" className="relative isolate hidden min-w-0 items-end overflow-hidden bg-brand-band px-8 py-10 text-brand-band-foreground @5xl/auth:flex @7xl/auth:p-14">
          <figure className="w-full max-w-xl">
              <picture className="absolute inset-0 -z-10 block bg-brand-band">
                <source media={desktopMedia} srcSet={srcSet} sizes={sizes} />
                {/* Next.js supplies the optimized source. The tiny fallback keeps mobile from fetching the photo. */}
                <img {...fallbackImage} alt={fallbackImage.alt} src={transparentPixel} className="h-full w-full object-cover object-[57%_50%]" />
              </picture>
              <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-brand-band/10 via-brand-band/60 to-brand-band" />
              <figcaption className="space-y-3 border-s-2 border-accent ps-5">
                <h2 id="auth-story" className="type-page wrap-anywhere">{t("title")}</h2>
                <p className="max-w-prose text-base/relaxed">{t("description")}</p>
                <p className="text-xs/relaxed">{t("imageDisclosure")}</p>
              </figcaption>
          </figure>
        </aside>
      </main>
    </div>
  );
}
