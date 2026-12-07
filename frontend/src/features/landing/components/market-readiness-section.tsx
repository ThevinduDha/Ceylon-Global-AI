import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import collection from "../../../../public/images/brand/export-collection.webp";

export async function MarketReadinessSection() {
  const t = await getTranslations("Landing");

  return (
    <section id="global-markets" aria-labelledby="markets-heading" tabIndex={-1} className="scroll-mt-4 bg-brand-band py-12 text-brand-band-foreground sm:py-16 lg:py-24 [--muted-foreground:var(--brand-band-foreground)] [--ring:var(--accent)]">
      <Container className="max-w-[90rem]">
        <EditorialSplit media={
          <EditorialPhoto image={collection} alt={t("markets.alt")} position="58% 52%"
            sizes="(min-width: 1440px) 800px, (min-width: 768px) 59vw, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
            caption={t("illustration")} />
        }>
          <p className="text-sm font-semibold text-accent">{t("markets.eyebrow")}</p>
          <h2 id="markets-heading" className="text-3xl/tight font-semibold tracking-tight sm:text-4xl/tight">{t("markets.title")}</h2>
          <p className="text-base/relaxed text-brand-band-foreground/90">{t("markets.description")}</p>
          <ul className="divide-y divide-brand-band-foreground/25 border-y border-brand-band-foreground/25 text-sm leading-relaxed">
            {(["discover", "position", "prepare"] as const).map((item) => (
              <li key={item} className="flex items-baseline gap-3 py-2.5">
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />
                {t(`markets.${item}`)}
              </li>
            ))}
          </ul>
          <p className="text-sm/relaxed text-brand-band-foreground/85">{t("markets.boundary")}</p>
        </EditorialSplit>
      </Container>
    </section>
  );
}
