import { ArrowUpRight, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { categories } from "@/features/products/product-contract";
import { ProductPhoto } from "@/features/products/product-media";
import { galleryCategory, galleryKind, type GalleryItem, type SavedItem } from "./actor-contract";
import { buyerHome } from "./actor-workspace";
import { BuyerSave } from "./buyer-save";

export type BuyerQuery = Record<string, string | string[] | undefined>;

export function galleryQuery(search: BuyerQuery) {
  const q = typeof search.q === "string" ? Array.from(search.q.normalize("NFC").trim()).slice(0, 80).join("") : "";
  const category = galleryCategory.safeParse(search.category).data;
  const kind = galleryKind.safeParse(search.kind).data ?? "product";
  const page = typeof search.page === "string" && /^[1-9][0-9]?$/.test(search.page) ? Math.min(50, Number(search.page)) : 1;
  return { q, category, kind, page };
}

export function galleryParams({ q, category, kind, page }: ReturnType<typeof galleryQuery>) {
  const query = new URLSearchParams({ kind, page: String(page) });
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  return query;
}

export function GalleryFilters({ query }: { query: ReturnType<typeof galleryQuery> }) {
  const t = useTranslations("ActorDashboard");
  const product = useTranslations("Products");
  const control = "min-h-11 w-full rounded-md border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-ring";
  const key = galleryParams(query).toString();
  return <form key={key} action={buyerHome} className="workspace-panel grid items-end gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]">
    <input type="hidden" name="view" value="discover" />
    <label className="grid gap-1.5 text-sm font-medium">{t("search")}<input name="q" type="search" maxLength={80} defaultValue={query.q} className={control} /></label>
    <label className="grid gap-1.5 text-sm font-medium">{t("browseType")}
      <select name="kind" defaultValue={query.kind} className={control}>
        <option value="product">{t("products")}</option><option value="artisan">{t("artisans")}</option>
      </select>
    </label>
    <label className="grid gap-1.5 text-sm font-medium">{t("category")}
      <select name="category" defaultValue={query.category ?? ""} className={control}>
        <option value="">{t("allCategories")}</option>
        {categories.map((category) => <option key={category} value={category}>{product(`categories.${category}`)}</option>)}
      </select>
    </label>
    <Button type="submit" className="min-h-11"><Search aria-hidden="true" />{t("search")}</Button>
  </form>;
}

function GalleryCard({ item, eager }: { item: GalleryItem; eager: boolean }) {
  const t = useTranslations("ActorDashboard");
  const product = useTranslations("Products");
  const showcase = `/showcase/${item.slug}`;
  return <article className="actor-gallery-item workspace-panel flex h-full flex-col">
    <ProductPhoto key={item.image.asset_id} src={`/api/public/portfolios/${item.slug}/images/${item.image.asset_id}`} alt={item.image.alt_text ?? ""}
      unavailable={product("imageUnavailable")} eager={eager} className="aspect-4/3 w-full" sizes="(max-width: 640px) 96vw, (max-width: 1200px) 44vw, 30vw" />
    <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
      {item.category && <p className="text-xs font-semibold text-muted-foreground">{product(`categories.${item.category}`)}</p>}
      <h2 className="type-section" dir="auto">{item.name}</h2>
      {item.kind === "product" && <p className="text-sm text-muted-foreground" dir="auto">{item.business_name}</p>}
      <Link href={showcase} prefetch={false} className="actor-dashboard-link mt-auto w-fit">
        {t("showcase")} <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
      </Link>
      {item.has_contact && <Link href={showcase + "#showcase-contact"} prefetch={false} className="actor-dashboard-link w-fit">{t("contact")}</Link>}
      <BuyerSave kind={item.kind} target={item.target} name={item.name} saved={item.saved} />
    </div>
  </article>;
}

export function GalleryItems({ entries, saved }: { entries: SavedItem[]; saved: boolean }) {
  const t = useTranslations("ActorDashboard");
  if (!entries.length) return <p role="status" className="workspace-panel p-5 text-sm text-muted-foreground">{t(saved ? "emptySaved" : "emptyGallery")}</p>;
  return <ul className="actor-gallery-grid">{entries.map(({ kind, target, item }, index) => <li key={`${kind}:${target}`}>
    {item ? <GalleryCard item={item} eager={index === 0} /> : <article className="workspace-panel space-y-3 p-5">
      <h2 className="type-section">{t("unavailableSaved")}</h2>
      <BuyerSave kind={kind} target={target} saved />
    </article>}
  </li>)}</ul>;
}

export function GalleryPagination({ query, saved, next }: { query: ReturnType<typeof galleryQuery>; saved: boolean; next: number | null }) {
  const t = useTranslations("ActorDashboard");
  function href(page: number) {
    const params = saved ? new URLSearchParams({ page: String(page) }) : galleryParams({ ...query, page });
    params.set("view", saved ? "saved" : "discover");
    return `${buyerHome}?${params}`;
  }
  if (query.page === 1 && !next) return null;
  return <nav aria-label={t("pages")} className="flex flex-wrap gap-2">
    {query.page > 1 && <Link href={href(query.page - 1)} className={buttonVariants({ variant: "outline" })}>{t("previous")}</Link>}
    {next && <Link href={href(next)} className={buttonVariants({ variant: "outline" })}>{t("next")}</Link>}
  </nav>;
}
