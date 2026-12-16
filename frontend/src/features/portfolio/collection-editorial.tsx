import Image from "next/image";
import { getTranslations } from "next-intl/server";

import type { PublicImage, PublicPortfolio } from "./portfolio-contract";
import "./showcase.css";

type Photo = Omit<PublicImage, "asset_id"> & { src: string };
type CollectionItem = Omit<PublicPortfolio["items"][number], "image"> & { image: Photo | null };
const contactLink = "showcase-link inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 wrap-anywhere";

function CollectionPhoto({ image, alt, eager }: { image: Photo; alt: string; eager?: boolean }) {
  return <Image unoptimized src={image.src} width={image.width} height={image.height}
    alt={image.alt_text ?? alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} />;
}

export async function CollectionEditorial({ collection }: {
  collection: Pick<PublicPortfolio, "business_name" | "contact"> & {
    title: string | null; introduction: string | null; cover_image: Photo | null; items: CollectionItem[];
  };
}) {
  const t = await getTranslations("Showcase");
  const products = await getTranslations("Products");
  const { title, introduction, business_name, cover_image: cover, items, contact } = collection;
  return <article className="showcase-collection">
    <header className="showcase-hero" data-cover={cover ? cover.width > cover.height ? "wide" : "upright" : "none"}>
      <div className="showcase-heading">
        <p className="showcase-maker">{business_name}</p>
        <h1 className="atelier-display">{title ?? t("untitled")}</h1>
        {introduction && <p className="showcase-introduction">{introduction}</p>}
      </div>
      {cover && <figure className="showcase-cover"><CollectionPhoto image={cover} alt={title ?? business_name} eager /></figure>}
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
        {items.map((item, index) => <li key={index} className="showcase-piece">
          <figure className="showcase-piece-photo">
            {item.image ? <CollectionPhoto image={item.image} alt={item.name} /> : <span>{t("noPhoto")}</span>}
          </figure>
          <div className="showcase-piece-text">
            <p className="showcase-craft">{products("categories." + item.category)} · {products("crafts." + item.craft_type)}</p>
            <h3 className="atelier-display">{item.name}</h3>
            {item.description && <p className="showcase-description">{item.description}</p>}
          </div>
        </li>)}
      </ol> : <p className="text-muted-foreground">{t("empty")}</p>}
    </section>
  </article>;
}
