import { getTranslations } from "next-intl/server";

export async function localizedMetadata(page: string) {
  const t = await getTranslations("Metadata");
  return { title: t(`${page}.title`), description: t(`${page}.description`) };
}
