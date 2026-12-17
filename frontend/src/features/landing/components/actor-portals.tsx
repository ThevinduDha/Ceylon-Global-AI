import { ArrowRight, RadioTower, Scissors, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { DemoEntryButton } from "@/features/auth/components/demo-entry-button";
import { accountSession } from "@/features/auth/server/account";
import { demoBrowserEnabled } from "@/features/auth/server/demo-switch";
import craft from "../../../../public/images/brand/artisan-craftsmanship.webp";
import collection from "../../../../public/images/brand/royal-product-showcase.webp";
import "./actor-portals.css";

const portals = [
  { role: "artisan", icon: Scissors, image: craft },
  { role: "buyer", icon: ShoppingBag, image: collection },
  { role: "operator", icon: RadioTower },
] as const;

export async function ActorPortals({ standalone = false }: { standalone?: boolean }) {
  const t = await getTranslations("Portals");
  if (standalone) {
    const showDemo = await demoBrowserEnabled() && (await accountSession()).status === 401;
    return <section aria-labelledby="portal-heading" className="portal-chooser">
      <Container className="max-w-[76rem] px-5 sm:px-8 lg:px-12">
        <header className="mx-auto mb-8 max-w-2xl space-y-3 text-center sm:mb-12">
          <h1 id="portal-heading" className="premium-display">{t("title")}</h1>
          <p className="text-base/relaxed text-muted-foreground">{t("description")}</p>
        </header>
        <ul className="portal-chooser-grid">
          {portals.map(({ role, icon: Icon }) => <li key={role} className="portal-choice" data-premium-actor={role}>
            <Link href={`/login/${role}`} aria-labelledby={`portal-${role}`} className="portal-choice-link">
              <span className="gradient-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.65} /></span>
              <div className="space-y-2">
                <h2 id={`portal-${role}`} className="text-xl/relaxed font-semibold">{t(`${role}.name`)}</h2>
                <p className="text-sm/relaxed text-muted-foreground">{t(`${role}.purpose`)}</p>
              </div>
              <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-primary">
                {t("signIn")} <ArrowRight aria-hidden="true" size={17} />
              </span>
            </Link>
            {showDemo && <div className="portal-choice-demo">
              <DemoEntryButton portal={role} label={t("tryDemo")} accessibleLabel={t("tryRoleDemo", { role: t(`${role}.name`) })} />
            </div>}
          </li>)}
        </ul>
        <div className="mt-7 flex flex-col items-center gap-2 text-center">
          {showDemo && <p className="text-sm text-muted-foreground">{t("demoDescription")}</p>}
          <Link href="/artisans" className="actor-public-link text-sm text-primary">{t("browse")}</Link>
        </div>
      </Container>
    </section>;
  }

  return (
    <section id="actor-portals" aria-labelledby="portal-heading" className="actor-portals py-14 sm:py-20 lg:py-24">
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl space-y-3">
            <h2 id="portal-heading" className="type-page">{t("title")}</h2>
            <p className="text-base/relaxed text-muted-foreground">{t("description")}</p>
          </div>
        </div>
        <ul className="actor-portal-grid">
          {portals.map(({ role, icon: Icon, ...media }) => (
            <li key={role} className="actor-portal-card" data-role={role} data-premium-actor={role}>
              <Link href={`/login/${role}`} aria-labelledby={`portal-${role}`} className="actor-portal-link">
                {"image" in media && (
                  <div className="actor-portal-image">
                    <Image src={media.image} alt="" fill loading="lazy"
                      sizes="(min-width: 1200px) 34vw, (min-width: 720px) 48vw, 92vw" />
                  </div>
                )}
                <div className="actor-portal-copy">
                  <span className="gradient-icon" aria-hidden="true"><Icon size={21} /></span>
                  <h3 id={`portal-${role}`} className="type-section">{t(`${role}.name`)}</h3>
                  <p>{t(`${role}.purpose`)}</p>
                  <span className="actor-portal-action">{t(`${role}.action`)} <ArrowRight aria-hidden="true" size={17} /></span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <p className="text-xs text-muted-foreground">{t("illustration")}</p>
          <Link href="/portals" className="actor-public-link">{t("allPortals")}</Link>
        </div>
      </Container>
    </section>
  );
}
