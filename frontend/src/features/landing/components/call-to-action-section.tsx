import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { PlatformAccessDialog } from "./platform-access-dialog";

export async function CallToActionSection() {
  const [t, nav] = await Promise.all([getTranslations("Landing.cta"), getTranslations("Navigation")]);

  return (
    <section aria-labelledby="cta-heading" className="py-14 text-center sm:py-20 lg:py-24">
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <div className="mx-auto max-w-xl space-y-4">
          <div aria-hidden="true" className="mx-auto h-px w-12 bg-accent" />
          <h2 id="cta-heading" className="type-page">{t("title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("description")}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <PlatformAccessDialog action="register" label={nav("getStarted")} showArrow className="min-h-12 max-w-full px-5" />
            <PlatformAccessDialog action="login" label={nav("login")} variant="outline" className="min-h-12 max-w-full px-5" />
          </div>
        </div>
      </Container>
    </section>
  );
}
