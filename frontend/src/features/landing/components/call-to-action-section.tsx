import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialCallToAction } from "@/components/shared/visual-presentation";
import { PlatformAccessDialog } from "./platform-access-dialog";

export async function CallToActionSection() {
  const [t, nav] = await Promise.all([getTranslations("Landing.cta"), getTranslations("Navigation")]);

  return (
    <section aria-labelledby="cta-heading" className="py-10 sm:py-14 lg:py-20">
      <Container className="max-w-[90rem] [&_h2]:text-3xl/tight md:[&_h2]:text-4xl/tight">
        <EditorialCallToAction
          title={t("title")}
          description={t("description")}
          heading="h2"
          headingId="cta-heading"
          action={
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <PlatformAccessDialog action="register" label={nav("getStarted")} showArrow className="max-w-full bg-accent font-semibold text-accent-foreground hover:bg-accent/90" />
              <PlatformAccessDialog action="login" label={nav("login")} variant="ghost" className="max-w-full hover:bg-brand-band-foreground/10 hover:text-brand-band-foreground dark:hover:bg-brand-band-foreground/10" />
            </div>
          }
        />
      </Container>
    </section>
  );
}
