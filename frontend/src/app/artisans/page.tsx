import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { categories, crafts } from "@/features/products/product-contract";
import { showcaseHref, showcaseImageHref } from "@/features/portfolio/portfolio-contract";
import { loadDirectory } from "@/features/portfolio/server/showcase-api";
import { ShowcaseShell } from "@/features/portfolio/showcase-shell";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const field = "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";
const link = "text-primary underline underline-offset-4";

export default async function ArtisanDirectory({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, t, taxonomy] = await Promise.all([
    searchParams, getTranslations("Directory"), getTranslations("Products"),
  ]);
  const q = typeof params.q === "string" ? params.q.trim().normalize("NFC") : "";
  const category = categories.find((entry) => entry === params.category);
  const craft = crafts.find((entry) => entry === params.craft);
  const page = typeof params.page === "string" && /^(?:[1-9]|[1-4][0-9]|50)$/.test(params.page)
    ? Number(params.page) : 1;
  const invalid = Object.keys(params).some((key) => !["q", "category", "craft", "page"].includes(key))
    || (params.q !== undefined && (typeof params.q !== "string" || /[\p{Cc}\p{Cs}]/u.test(params.q) || Array.from(params.q).length > 80))
    || (Boolean(params.category) && !category) || (Boolean(params.craft) && !craft)
    || (params.page !== undefined && String(page) !== params.page);
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  if (craft) query.set("craft", craft);
  const pageHref = (value: number) => {
    const next = new URLSearchParams(query);
    if (value !== 1) next.set("page", String(value));
    return "/artisans" + (next.size ? "?" + next : "");
  };
  const results = invalid ? null : await loadDirectory(new URL(pageHref(page), "http://localhost").searchParams, page);
  return <ShowcaseShell>
    <div className="min-h-[55svh] space-y-6 py-8 sm:py-12">
      <Link href="/" className={link}>{t("home")}</Link>
      <h1 className="atelier-display text-4xl sm:text-5xl">{t("title")}</h1>
      <form action="/artisans" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto_auto]">
        <label className="grid gap-1 text-sm font-medium">{t("search")}
          <input type="search" name="q" maxLength={80} defaultValue={invalid ? "" : q} className={field} />
        </label>
        <div className="grid gap-1 text-sm font-medium">
          <label htmlFor="directory-category">{t("category")}</label>
          <select id="directory-category" name="category" defaultValue={category ?? ""} className={field}>
            <option value="">{t("allCategories")}</option>
            {categories.map((entry) => <option key={entry} value={entry}>{taxonomy("categories." + entry)}</option>)}
          </select>
        </div>
        <div className="grid gap-1 text-sm font-medium">
          <label htmlFor="directory-craft">{t("craft")}</label>
          <select id="directory-craft" name="craft" defaultValue={craft ?? ""} className={field}>
            <option value="">{t("allCrafts")}</option>
            {crafts.map((entry) => <option key={entry} value={entry}>{taxonomy("crafts." + entry)}</option>)}
          </select>
        </div>
        <Button type="submit" className="min-h-11">{t("apply")}</Button>
        <a href="/artisans" className={link + " flex min-h-11 items-center"}>{t("reset")}</a>
      </form>
      {!results ? <p role="status">{t(invalid ? "invalid" : "unavailable")}</p>
        : results.items.length === 0 ? <p role="status">{t("empty")}</p>
        : <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {results.items.map((item) => <li key={item.slug} className="min-w-0 overflow-hidden rounded-lg border bg-card">
            <Image unoptimized loading="lazy" width={item.cover_image.width} height={item.cover_image.height}
              src={showcaseImageHref(item.slug, item.cover_image.asset_id)} alt={item.cover_image.alt_text ?? ""}
              className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-3 p-4 wrap-anywhere">
              <h2 className="atelier-display text-2xl"><a href={showcaseHref(item.slug)} className={link}>{item.business_name}</a></h2>
              <p className="text-sm text-muted-foreground">{item.crafts.map((entry) => taxonomy("crafts." + entry)).join(" · ")}</p>
              <p>{item.introduction}</p>
              <ul aria-label={t("products")} className="list-disc space-y-1 ps-5 text-sm">
                {item.products.map((product, index) => <li key={index}>{product.name} · {taxonomy("categories." + product.category)}</li>)}
              </ul>
            </div>
          </li>)}
        </ul>}
      {results && (page > 1 || results.next_page) && <nav aria-label={t("pagination")} className="flex gap-5">
        {page > 1 && <a className={link} href={pageHref(page - 1)}>{t("previous")}</a>}
        {results.next_page && <a className={link} href={pageHref(results.next_page)}>{t("next")}</a>}
      </nav>}
    </div>
  </ShowcaseShell>;
}
