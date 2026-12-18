import { Mail } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { buttonVariants } from "@/components/ui/button";
import { enquiryMailto } from "./enquiry-mailto";

export async function ProductEnquiry({ email, business, product, href }: { email: string; business: string; product: string; href: string }) {
  const t = await getTranslations("Enhancements");
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") === "https" ? "https" : "http";
  const link = host && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host) ? protocol + "://" + host + href : "";
  const subject = t("enquirySubject", { product });
  const body = t("enquiryBody", { business, product }) + (link ? "\r\n\r\n" + link : "");
  return <a className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}
    href={enquiryMailto(email, subject, body)}><Mail aria-hidden="true" />{t("enquire")}</a>;
}
