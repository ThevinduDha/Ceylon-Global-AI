import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { localeCookie, resolveLocale } from "./locales";

const catalogs = {
  en: () => import("./messages/en.json"),
  si: () => import("./messages/si.json"),
  ta: () => import("./messages/ta.json"),
};

export default getRequestConfig(async () => {
  const locale = resolveLocale((await cookies()).get(localeCookie)?.value);
  return { locale, messages: (await catalogs[locale]()).default };
});
