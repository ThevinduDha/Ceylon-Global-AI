import { ArrowRight, RadioTower, Scissors, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Container } from "@/components/layout/container";
import { actorAccessEnabled } from "@/features/auth/server/actor";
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
  const Heading = standalone ? "h1" : "h2";
  const CardHeading = standalone ? "h2" : "h3";
  const showDemo = standalone && actorAccessEnabled() && process.env.CEYLON_LOCAL_DEMO_ACCESS === "true";

  return (
    <section id="actor-portals" aria-labelledby="portal-heading" className="actor-portals py-14 sm:py-20 lg:py-24">
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl space-y-3">
            <Heading id="portal-heading" className="type-page">{t("title")}</Heading>
            <p className="text-base/relaxed text-muted-foreground">{t("description")}</p>
          </div>
          {standalone && <Link href="/artisans" className="actor-public-link">{t("browse")}</Link>}
        </div>
        <ul className="actor-portal-grid">
          {portals.map(({ role, icon: Icon, ...media }) => (
            <li key={role} className="actor-portal-card" data-role={role}>
              <Link href={`/login/${role}`} aria-labelledby={`portal-${role}`} className="actor-portal-link">
                {"image" in media && (
                  <div className="actor-portal-image">
                    <Image src={media.image} alt="" fill loading={standalone ? "eager" : "lazy"}
                      sizes="(min-width: 1200px) 34vw, (min-width: 720px) 48vw, 92vw" />
                  </div>
                )}
                <div className="actor-portal-copy">
                  <Icon aria-hidden="true" className="actor-portal-icon" size={21} />
                  <CardHeading id={`portal-${role}`} className="type-section">{t(`${role}.name`)}</CardHeading>
                  <p>{t(`${role}.purpose`)}</p>
                  <span className="actor-portal-action">{t(`${role}.action`)} <ArrowRight aria-hidden="true" size={17} /></span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <p className="text-xs text-muted-foreground">{t("illustration")}</p>
          {!standalone && <Link href="/portals" className="actor-public-link">{t("allPortals")}</Link>}
        </div>
        {showDemo && (
          <div aria-labelledby="demo-access-heading" className="mt-10 border-t pt-6">
            <h2 id="demo-access-heading" className="type-section">{t("demoTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("demoDescription")}</p>
            <ul className="mt-3 flex flex-wrap gap-x-6">
              {portals.map(({ role }) => (
                <li key={role}><Link className="actor-public-link" href={`/login/${role}`} dir="ltr">{role}@demo.example</Link></li>
              ))}
            </ul>
          </div>
        )}
      </Container>
    </section>
  );
}
