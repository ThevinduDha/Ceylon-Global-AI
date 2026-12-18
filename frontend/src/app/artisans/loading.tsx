import { getTranslations } from "next-intl/server";
import { LoadingState } from "@/components/shared/loading-state";
import { ShowcaseShell } from "@/features/portfolio/showcase-shell";

export default async function LoadingDirectory() {
  const t = await getTranslations("Directory");
  return <ShowcaseShell directory>
    <div className="space-y-6 py-8 sm:py-12">
      <h1 className="atelier-display directory-heading">{t("title")}</h1>
      <LoadingState label={t("loading")} />
    </div>
  </ShowcaseShell>;
}
