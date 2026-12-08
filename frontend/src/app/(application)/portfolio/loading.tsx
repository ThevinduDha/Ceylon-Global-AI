import { getTranslations } from "next-intl/server";

export default async function Loading() {
  const t = await getTranslations("Portfolio");
  return <main className="mx-auto max-w-5xl p-6" aria-busy="true">
    <p role="status" className="text-sm text-muted-foreground">{t("loading")}</p>
  </main>;
}
