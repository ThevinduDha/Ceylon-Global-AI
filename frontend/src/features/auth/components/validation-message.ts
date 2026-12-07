import { useTranslations } from "next-intl";
import { NEW_PASSWORD_MIN_LENGTH } from "../schemas/auth-schemas";

export function useValidationMessage() {
  const t = useTranslations("Validation");
  return (key?: string) => {
    if (key === "fullName") return t(key, { max: 100 });
    if (key === "passwordMin") return t(key, { min: NEW_PASSWORD_MIN_LENGTH });
    if (key === "passwordMax") return t(key, { max: 72 });
    if (key && t.has(key)) return t(key);
    return t("invalidField");
  };
}
