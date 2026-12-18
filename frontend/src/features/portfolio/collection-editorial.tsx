import { ArrowDown, Mail } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";

import { showcaseHref, showcasePieceId, type PublicImage, type PublicPortfolio } from "./portfolio-contract";
import { ShareLink } from "@/components/shared/share-link";
import { ProductEnquiry } from "./product-enquiry";
import { loadOffer } from "@/features/marketplace/server";
import { BuyLink, OfferFacts } from "@/features/marketplace/offer-facts";
import { ShowcasePhoto } from "./showcase-photo";
import "./showcase.css";

type Photo = Omit<PublicImage, "asset_id"> & { src: string; asset_id?: string };
type CollectionItem = Omit<PublicPortfolio["items"][number], "image"> & { image: Photo | null };
const contactLink = "showcase-link inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 wrap-anywhere";

export async function CollectionEditorial({ collection, publishedSlug }: {
  publishedSlug?: string;
  collection: Pick<PublicPortfolio, "business_name" | "contact"> & {
    title: string | null; introduction: string | null; cover_image: Photo | null; items: CollectionItem[];
  };
}) {
  const t = await getTranslations("Showcase");
  const products = await getTranslations("Products");
  const enhancements = await getTranslations("Enhancements");
  const offers = await Promise.all(collection.items.map(item => publishedSlug && item.image?.asset_id ? loadOffer(item.image.asset_id) : null));
  const { title, introduction, business_name, cover_image: cover, items, contact } = collection;
  return <article className="showcase-collection">
    <header className="showcase-hero" data-cover={cover ? cover.width > cover.height ? "wide" : "upright" : "none"}>
      <div className="showcase-heading">
        <p className="showcase-maker">{business_name}</p>
        <h1 className="atelier-display">{title ?? t("untitled")}</h1>
        {introduction && <p className="showcase-introduction">{introduction}</p>}
        {items.length > 0 && <a href="#showcase-collection" className={buttonVariants({ variant: "secondary", className: "mt-5" })}>
          {t("collection")}<ArrowDown aria-hidden="true" />
        </a>}
      </div>
      {cover && <figure className="showcase-cover"><ShowcasePhoto image={cover} alt={title ?? business_name}
        unavailable={products("imageUnavailable")} eager /></figure>}
    </header>
    {contact && <section className="showcase-selection space-y-3" aria-labelledby="showcase-contact">
      <h2 className="atelier-display" id="showcase-contact">{t("contact.title")}</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {contact.email && <li><a className={contactLink} href={"mailto:" + contact.email}>{contact.email}</a></li>}
        {(["website", "facebook", "instagram"] as const).map((platform) => contact[platform] &&
          <li key={platform}><a className={contactLink} href={contact[platform]} rel="noreferrer noopener">{t("contact." + platform)}</a></li>)}
      </ul>
    </section>}
    <section className="showcase-selection" aria-labelledby="showcase-collection">
      <h2 className="atelier-display" id="showcase-collection">{t("collection")}</h2>
      {items.length ? <ol className="showcase-grid" data-single={items.length === 1} data-columns={Math.min(items.length, 3)}>
        {items.map((item, index) => <li key={item.image?.asset_id ?? index} tabIndex={item.image?.asset_id ? -1 : undefined}
          id={item.image?.asset_id ? showcasePieceId(item.image.asset_id) : undefined} className="showcase-piece">
          <figure className="showcase-piece-photo">
            {item.image ? <ShowcasePhoto image={item.image} alt={item.name} unavailable={products("imageUnavailable")} /> : <span>{t("noPhoto")}</span>}
          </figure>
          <div className="showcase-piece-text">
            <p className="showcase-craft">{products("categories." + item.category)} · {products("crafts." + item.craft_type)}</p>
            <h3 className="atelier-display">{item.name}</h3>
            {item.description && <p className="showcase-description">{item.description}</p>}
            {offers[index] && <><OfferFacts offer={offers[index]} /><BuyLink offer={offers[index]} /></>}
            {publishedSlug && item.image?.asset_id && <div className="flex flex-wrap gap-2">
              <ShareLink href={showcaseHref(publishedSlug, item.image.asset_id)} kind="product" />
              {contact?.email ? <ProductEnquiry email={contact.email} business={business_name} product={item.name}
                href={showcaseHref(publishedSlug, item.image.asset_id)} /> : contact ? <a href="#showcase-contact" className={buttonVariants({ variant: "outline" })}><Mail aria-hidden="true" />{t("contact.title")}</a> : <p className="text-sm text-muted-foreground">{enhancements("none")}</p>}
            </div>}
          </div>
        </li>)}
      </ol> : <p className="text-muted-foreground">{t("empty")}</p>}
    </section>
  </article>;
}
