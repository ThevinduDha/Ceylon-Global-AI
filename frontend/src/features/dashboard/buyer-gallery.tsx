import { ArrowUpRight, Bookmark, Search, ShoppingBag, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { ShareLink } from "@/components/shared/share-link";
import { showcaseHref, showcaseImageHref } from "@/features/portfolio/portfolio-contract";
import { z } from "zod";
import { money } from "@/features/marketplace/contract";
import { categories, crafts } from "@/features/products/product-contract";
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
  const craft = z.enum(crafts).safeParse(search.craft).data;
  const currency = z.enum(["LKR", "USD"]).safeParse(search.currency).data;
  const availability = z.enum(["in_stock", "made_to_order", "enquire"]).safeParse(search.availability).data;
  const sort = currency ? z.enum(["price_asc", "price_desc", "name"]).safeParse(search.sort).data : undefined;
  const price = (value: unknown) => currency && typeof value === "string" && /^\d{1,9}(\.\d{1,2})?$/.test(value) ? value : undefined;
  return { q, category, kind, page, craft, currency, availability, sort, minimum: price(search.minimum), maximum: price(search.maximum) };
}

export function galleryParams({ q, category, kind, page, craft, currency, availability, sort, minimum, maximum }: ReturnType<typeof galleryQuery>) {
  const query = new URLSearchParams({ kind, page: String(page) });
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  if (kind === "product") {
    for (const [key, value] of Object.entries({ craft, currency, availability, sort, minimum, maximum })) {
      if (value) query.set(key, value);
    }
  }
  return query;
}

export function GalleryFilters({ query }: { query: ReturnType<typeof galleryQuery> }) {
  const t = useTranslations("ActorDashboard");
  const product = useTranslations("Products");
  const m = useTranslations("Marketplace");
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
      className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="view" value="discover" />
      <input type="hidden" name="kind" value={query.kind} />
      <label className="grid gap-1.5 text-sm font-medium">{t("search")}<input name="q" type="search" maxLength={80} defaultValue={query.q} className={control} /></label>
      <label className="grid gap-1.5 text-sm font-medium">{t("category")}
        <select name="category" defaultValue={query.category ?? ""} className={control}>
          <option value="">{t("allCategories")}</option>
          {categories.map((category) => <option key={category} value={category}>{product(`categories.${category}`)}</option>)}
        </select>
      </label>
      {query.kind === "product" && <>
        <label className="grid gap-1.5 text-sm font-medium">{m("craft")}<select className={control} name="craft" defaultValue={query.craft ?? ""}>
          <option value="">{m("all")}</option>{crafts.map(craft => <option key={craft} value={craft}>{product("crafts." + craft)}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium">{m("availability")}<select className={control} name="availability" defaultValue={query.availability ?? ""}>
          <option value="">{m("all")}</option>{(["in_stock","made_to_order","enquire"] as const).map(value => <option key={value} value={value}>{m(value)}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium">{m("currency")}<select className={control} name="currency" defaultValue={query.currency ?? ""}>
          <option value="">{m("all")}</option><option>LKR</option><option>USD</option></select></label>
        <label className="grid gap-1.5 text-sm font-medium">{m("minPrice")}<input type="number" min="0" step="0.01" className={control} name="minimum" defaultValue={query.minimum} /></label>
        <label className="grid gap-1.5 text-sm font-medium">{m("maxPrice")}<input type="number" min="0" step="0.01" className={control} name="maximum" defaultValue={query.maximum} /></label>
        <label className="grid gap-1.5 text-sm font-medium">{m("sort")}<select className={control} name="sort" defaultValue={query.sort ?? "name"}>
          <option value="name">{m("nameSort")}</option><option value="price_asc">{m("lowHigh")}</option><option value="price_desc">{m("highLow")}</option></select></label>
        <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">{m("currencyHelp")}</p>
      </>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit"><Search aria-hidden="true" />{t("search")}</Button>
        {(query.q || query.category || query.craft || query.currency || query.availability) && <Link href={`${buyerHome}?view=discover&kind=${query.kind}`} prefetch={false}
          className={buttonVariants({ variant: "outline" })}>{t("resetGallery")}</Link>}
      </div>
    </form>
  </section>;
}

function GalleryCard({ item, eager }: { item: GalleryItem; eager: boolean }) {
  const t = useTranslations("ActorDashboard");
  const product = useTranslations("Products");
  const m = useTranslations("Marketplace");
  const showcase = showcaseHref(item.slug, item.kind === "product" ? item.image.asset_id : undefined);
  return <article className="actor-gallery-item workspace-panel flex h-full flex-col">
    <ProductPhoto key={item.image.asset_id} src={showcaseImageHref(item.slug, item.image.asset_id)} alt={item.image.alt_text ?? ""}
      unavailable={t("publicationImageUnavailable")} eager={eager} fit="contain" className="buyer-gallery-photo"
      sizes="(max-width: 640px) 96vw, (max-width: 1200px) 44vw, 32vw" />
    <div className="flex flex-1 flex-col gap-2 p-4 sm:p-6">
      <p className="buyer-category">{item.category ? product(`categories.${item.category}`) : t("artisans")}</p>
      <h2 className="text-xl/relaxed font-semibold sm:text-2xl" dir="auto">{item.name}</h2>
      {item.kind === "product" && <p className="text-sm text-muted-foreground" dir="auto">{item.business_name}</p>}
      {item.craft_type && <p className="text-sm text-muted-foreground">{product("crafts." + item.craft_type)}</p>}
      {item.offer && <div className="space-y-1">
        <p className="text-xl font-semibold">{money(item.offer.price, item.offer.currency)}{item.offer.selling_unit ? " / " + m("sellingUnits." + item.offer.selling_unit) : ""}</p>
        <p className="text-sm text-muted-foreground">{m(item.offer.availability)} &middot; {m("minimum")} {item.offer.minimum_quantity}</p>
        <p className="text-sm text-muted-foreground">{item.offer.materials.map(material => product("materials." + material)).join(", ")}</p>
        {item.offer.lead_time_days !== null && <p className="text-sm text-muted-foreground">{m("leadTimeSummary", { count: item.offer.lead_time_days })}</p>}
      </div>}
      <div className="mt-auto flex flex-wrap items-start gap-2 border-t pt-4">
        <a href={showcase} className={buttonVariants({ variant: "secondary" })}>
          {item.kind === "product" ? m("details") : t("showcase")} <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </a>
        <BuyerSave kind={item.kind} target={item.target} name={item.name} saved={item.saved} />
        {item.kind === "product" && <ShareLink href={showcase} kind="product" />}
      </div>
      {item.kind === "product" && (item.offer ? <a href={"/buyer/checkout?asset=" + item.offer.asset_id} className={buttonVariants()}>{m("buy")}</a> :
        <a href={showcase} className={buttonVariants({ variant: "outline" })}>{m("enquire")}</a>)}
      {item.has_contact && <a href={showcaseHref(item.slug) + "#showcase-contact"} className="actor-dashboard-link w-fit">{t("contact")}</a>}
    </div>
  </article>;
}

export function GalleryItems({ entries, saved, query }: { entries: SavedItem[]; saved: boolean; query: ReturnType<typeof galleryQuery> }) {
  const t = useTranslations("ActorDashboard");
  const filtered = Boolean(query.q || query.category || query.currency || query.craft || query.availability || query.page > 1);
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
