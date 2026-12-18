import { ArrowUpRight, Bookmark, Search, ShoppingBag, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { ShareLink } from "@/components/shared/share-link";
import { showcaseHref, showcaseImageHref } from "@/features/portfolio/portfolio-contract";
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
  const control = "min-h-11 w-full min-w-0 rounded-md border border-input bg-field px-3 focus-visible:outline-2 focus-visible:outline-ring";
  const key = galleryParams(query).toString();
  return <section className="workspace-panel buyer-discovery">
    <nav aria-label={t("browseType")} className="buyer-collection-nav">
      {([{ kind: "product", label: t("products"), Icon: ShoppingBag },
        { kind: "artisan", label: t("artisans"), Icon: Users }] as const).map(({ kind, label, Icon }) => {
        const params = galleryParams({ ...query, kind, page: 1 });
        params.set("view", "discover");
        return <Link key={kind} href={buyerHome + "?" + params} prefetch={false}
          aria-current={query.kind === kind ? "page" : undefined}>
          <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
        </Link>;
      })}
      <Link href={buyerHome + "?view=saved"} prefetch={false}><Bookmark aria-hidden="true" className="size-4 shrink-0" />{t("saved")}</Link>
    </nav>
    <form key={key} action={buyerHome} role="search" aria-label={t("search")}
      className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
      <input type="hidden" name="view" value="discover" />
      <input type="hidden" name="kind" value={query.kind} />
      <label className="grid gap-1.5 text-sm font-medium">{t("search")}<input name="q" type="search" maxLength={80} defaultValue={query.q} className={control} /></label>
      <label className="grid gap-1.5 text-sm font-medium">{t("category")}
        <select name="category" defaultValue={query.category ?? ""} className={control}>
          <option value="">{t("allCategories")}</option>
          {categories.map((category) => <option key={category} value={category}>{product(`categories.${category}`)}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit"><Search aria-hidden="true" />{t("search")}</Button>
        {(query.q || query.category) && <Link href={`${buyerHome}?view=discover&kind=${query.kind}`} prefetch={false}
          className={buttonVariants({ variant: "outline" })}>{t("resetGallery")}</Link>}
      </div>
    </form>
  </section>;
}

function GalleryCard({ item, eager }: { item: GalleryItem; eager: boolean }) {
  const t = useTranslations("ActorDashboard");
  const product = useTranslations("Products");
  const showcase = showcaseHref(item.slug, item.kind === "product" ? item.image.asset_id : undefined);
  return <article className="actor-gallery-item workspace-panel flex h-full flex-col">
    <ProductPhoto key={item.image.asset_id} src={showcaseImageHref(item.slug, item.image.asset_id)} alt={item.image.alt_text ?? ""}
      unavailable={t("publicationImageUnavailable")} eager={eager} fit="contain" className="buyer-gallery-photo"
      sizes="(max-width: 640px) 96vw, (max-width: 1200px) 44vw, 32vw" />
    <div className="flex flex-1 flex-col gap-2 p-4 sm:p-6">
      <p className="buyer-category">{item.category ? product(`categories.${item.category}`) : t("artisans")}</p>
      <h2 className="text-xl/relaxed font-semibold sm:text-2xl" dir="auto">{item.name}</h2>
      {item.kind === "product" && <p className="text-sm text-muted-foreground" dir="auto">{item.business_name}</p>}
      <div className="mt-auto flex flex-wrap items-start gap-2 border-t pt-4">
        <a href={showcase} className={buttonVariants({ variant: "secondary" })}>
          {t("showcase")} <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </a>
        <BuyerSave kind={item.kind} target={item.target} name={item.name} saved={item.saved} />
        {item.kind === "product" && <ShareLink href={showcase} kind="product" />}
      </div>
      {item.has_contact && <a href={showcaseHref(item.slug) + "#showcase-contact"} className="actor-dashboard-link w-fit">{t("contact")}</a>}
    </div>
  </article>;
}

export function GalleryItems({ entries, saved, query }: { entries: SavedItem[]; saved: boolean; query: ReturnType<typeof galleryQuery> }) {
  const t = useTranslations("ActorDashboard");
  const filtered = Boolean(query.q || query.category || query.page > 1);
  const alternate = query.kind === "artisan" ? "product" : "artisan";
  const nextKind = saved || filtered ? query.kind : alternate;
  if (!entries.length) return <EmptyState title={t(saved ? "emptySaved" : "emptyGallery")}
    description={t(saved ? "savedDescription" : "gallerySearchHelp")}
    icon={saved ? <Bookmark /> : <Search />}
    action={(saved || (!query.q && !query.category)) && <Link href={`${buyerHome}?view=discover&kind=${nextKind}`} className={buttonVariants({ variant: "outline" })}>
      {t(saved ? "discover" : filtered ? "resetGallery" : alternate === "artisan" ? "artisans" : "products")}</Link>} />;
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
