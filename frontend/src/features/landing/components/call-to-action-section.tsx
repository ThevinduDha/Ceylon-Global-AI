import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import Image from "next/image";
import { PlatformAccessDialog } from "./platform-access-dialog";
import trade from "@/assets/cinematic/historic-global-trade.webp";

export async function CallToActionSection() {
  const [t, nav, hero] = await Promise.all([getTranslations("Landing.cta"), getTranslations("Navigation"), getTranslations("Landing.hero")]);

  return (
    <section aria-labelledby="cta-heading" className="heritage-closing py-20 text-center sm:py-28 lg:py-36">
      <Image src={trade} alt="" fill sizes="100vw" className="-z-10 object-cover object-center" />
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <div className="closing-copy mx-auto max-w-2xl space-y-5">
          <div aria-hidden="true" className="mx-auto h-px w-12 bg-accent" />
          <h2 id="cta-heading" className="type-page text-balance">{t("title")}</h2>
          <p className="text-base/relaxed">{t("description")}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <PlatformAccessDialog action="register" label={hero("explore")} showArrow className="heritage-gold min-h-12 max-w-full px-5" />
            <PlatformAccessDialog action="login" label={nav("login")} variant="outline" className="min-h-12 max-w-full px-5" />
          </div>
          <p className="pt-2 text-xs">{hero("studyDisclosure")}</p>
        </div>
      </Container>
    </section>
  );
}
