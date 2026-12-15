import { getTranslations } from "next-intl/server";

export default async function LoadingDirectory() {
  const t = await getTranslations("Directory");
  return <p role="status" className="p-6">{t("loading")}</p>;
}
