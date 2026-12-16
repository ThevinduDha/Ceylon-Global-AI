import { useTranslations } from "next-intl";
import { LotusBloom } from "@/components/shared/lotus-bloom";

export function HeritageLockup() {
  const t = useTranslations("Navigation");
  return <span className="heritage-lockup">
    <LotusBloom size={43} />
    <span><strong>Ceylon Global AI</strong><small>{t("lotus")}</small></span>
  </span>;
}
