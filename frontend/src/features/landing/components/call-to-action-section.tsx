import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { PlatformAccessDialog } from "./platform-access-dialog";

export async function CallToActionSection() {
  const t = await getTranslations("Landing");
  const nav = await getTranslations("Navigation");
  return (
    <section aria-labelledby="cta-heading" className="py-16 md:py-20 lg:py-24">
      <Container>
        <div className="relative isolate overflow-hidden rounded-2xl bg-brand-band px-6 py-12 text-center text-brand-band-foreground sm:px-10 md:py-16 [--ring:var(--accent)]">
          <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-20 [background-image:linear-gradient(45deg,transparent_45%,var(--accent)_45%,var(--accent)_50%,transparent_50%,transparent_95%,var(--accent)_95%)] [background-size:28px_28px]" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,var(--brand-band)_20%,transparent_85%)]" />
          <p className="text-xs font-semibold tracking-[0.16em] text-brand-band-foreground uppercase">{t("cta.eyebrow")}</p>
          <h2 id="cta-heading" className="mx-auto mt-3 max-w-3xl text-3xl/tight font-semibold tracking-tight md:text-4xl/tight">{t("cta.title")}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base/relaxed text-brand-band-foreground/75">{t("cta.description")}</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <PlatformAccessDialog action="register" label={nav("getStarted")} showArrow className="bg-accent text-accent-foreground hover:bg-accent/90" />
            <a href="#features" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/45 px-4 text-sm font-medium text-brand-band-foreground transition-colors hover:bg-white/10">{t("cta.review")}</a>
          </div>
        </div>
      </Container>
    </section>
  );
}
