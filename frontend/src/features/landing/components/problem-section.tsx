import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import craftExhibition from "@/assets/cinematic/royal-craft-gallery.webp";

export async function ProblemSection() {
  const [t, studies] = await Promise.all([getTranslations("Landing"), getTranslations("BrandFoundation")]);

  return (
    <section id="about" aria-labelledby="about-heading" tabIndex={-1} className="heritage-story heritage-rule scroll-mt-4 border-b py-14 sm:py-20 lg:py-24">
      <Container className="max-w-[90rem] px-5 lg:px-12 xl:px-16">
        <EditorialSplit mediaSide="start" media={
          <EditorialPhoto image={craftExhibition} alt={studies("scenes.gallery.description")} position="55% 50%"
            sizes="(min-width: 1440px) 760px, (min-width: 768px) 56vw, calc(100vw - 40px)"
            caption={t("hero.studyDisclosure")} />
        }>
          <p className="flex items-center gap-3 text-sm font-semibold text-primary">
            <span aria-hidden="true" className="h-px w-7 shrink-0 bg-accent" />{t("problem.eyebrow")}
          </p>
          <h2 id="about-heading" className="type-page">{t("problem.title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("problem.description")}</p>
          <p className="border-s-2 border-accent ps-4 text-base/relaxed">{t("problem.approach")}</p>
        </EditorialSplit>
      </Container>
    </section>
  );
}
