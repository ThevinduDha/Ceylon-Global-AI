import { getTranslations } from "next-intl/server";

import { Button, buttonVariants } from "@/components/ui/button";
import { categories, crafts } from "@/features/products/product-contract";
import { ProductPhoto } from "@/features/products/product-media";
import { showcaseHref, showcaseImageHref } from "@/features/portfolio/portfolio-contract";
import { loadDirectory } from "@/features/portfolio/server/showcase-api";
import { ShowcaseShell } from "@/features/portfolio/showcase-shell";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const field = "atelier-field min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm";
const link = "showcase-link text-primary underline underline-offset-4";

export default async function ArtisanDirectory({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, t, taxonomy, common] = await Promise.all([
    searchParams, getTranslations("Directory"), getTranslations("Products"), getTranslations("Common"),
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
  return <ShowcaseShell directory>
    <div className="min-h-[55svh] space-y-6 py-8 sm:space-y-8 sm:py-12">
      <h1 className="atelier-display directory-heading wrap-anywhere">{t("title")}</h1>
      <form action="/artisans" role="search" aria-label={t("title")}
        className="directory-filters grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">{t("search")}
          <input type="search" name="q" maxLength={80} defaultValue={invalid ? "" : q} className={field} />
        </label>
        <div className="grid min-w-0 gap-1.5 text-sm font-medium">
          <label htmlFor="directory-category">{t("category")}</label>
          <select id="directory-category" name="category" defaultValue={category ?? ""} className={field}>
            <option value="">{t("allCategories")}</option>
            {categories.map((entry) => <option key={entry} value={entry}>{taxonomy("categories." + entry)}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5 text-sm font-medium">
          <label htmlFor="directory-craft">{t("craft")}</label>
          <select id="directory-craft" name="craft" defaultValue={craft ?? ""} className={field}>
            <option value="">{t("allCrafts")}</option>
            {crafts.map((entry) => <option key={entry} value={entry}>{taxonomy("crafts." + entry)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Button type="submit" className="min-h-11 whitespace-normal">{t("apply")}</Button>
          <a href="/artisans" className={link + " inline-flex min-h-11 items-center text-sm"}>{t("reset")}</a>
        </div>
      </form>
      {!results ? <div className="directory-status space-y-3">
        <p role="alert">{t(invalid ? "invalid" : "unavailable")}</p>
        <a href={invalid ? "/artisans" : pageHref(page)} className={buttonVariants({ variant: "outline" })}>
          {invalid ? t("reset") : common("retry")}
        </a>
      </div>
        : results.items.length === 0 ? <p role="status" className="directory-status">{t("empty")}</p>
        : <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 xl:gap-7">
          {results.items.map((item, index) => <li key={item.slug} className="directory-card min-w-0 overflow-hidden rounded-lg border bg-card">
            <ProductPhoto key={item.cover_image.asset_id} fit="contain" eager={index === 0}
              src={showcaseImageHref(item.slug, item.cover_image.asset_id)} alt={item.cover_image.alt_text ?? ""}
              unavailable={taxonomy("imageUnavailable")} sizes="(min-width: 1280px) 30vw, (min-width: 640px) 46vw, 92vw"
              className="directory-photo aspect-4/3 w-full" />
            <div className="space-y-3 p-4 wrap-anywhere sm:p-5">
              <h2 className="atelier-display text-2xl/tight"><a href={showcaseHref(item.slug)} className={link}>{item.business_name}</a></h2>
              <p className="text-sm font-semibold text-primary">{item.crafts.map((entry) => taxonomy("crafts." + entry)).join(" · ")}</p>
              <p className="text-sm/relaxed text-muted-foreground">{item.introduction}</p>
              <ul aria-label={t("products")} className="list-disc space-y-1 border-t pt-3 ps-5 text-sm">
                {item.products.map((product, index) => <li key={index}>{product.name} · {taxonomy("categories." + product.category)}</li>)}
              </ul>
            </div>
          </li>)}
        </ul>}
      {results && (page > 1 || results.next_page) && <nav aria-label={t("pagination")} className="flex flex-wrap gap-x-5 border-t pt-2">
        {page > 1 && <a className={link + " inline-flex min-h-11 items-center"} href={pageHref(page - 1)}>{t("previous")}</a>}
        {results.next_page && <a className={link + " inline-flex min-h-11 items-center"} href={pageHref(results.next_page)}>{t("next")}</a>}
      </nav>}
    </div>
  </ShowcaseShell>;
}
