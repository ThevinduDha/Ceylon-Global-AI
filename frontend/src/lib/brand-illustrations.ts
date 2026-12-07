import { getTranslations } from "next-intl/server";
import batik from "../../public/images/brand/luxury-batik.webp";
import craft from "../../public/images/brand/artisan-craftsmanship.webp";
import handloom from "../../public/images/brand/premium-handloom.webp";
import craftsmanship from "../../public/images/brand/hero-craftsmanship.webp";
import artisan from "../../public/images/brand/hero-artisan.webp";
import technology from "../../public/images/brand/hero-ai-business.webp";
import markets from "../../public/images/brand/hero-global-market.webp";
import exportPresentation from "../../public/images/brand/hero-export.webp";

const illustrations = [
  { id: "batik", image: batik, position: "78% 50%" },
  { id: "craft", image: craft, position: "60% 55%" },
  { id: "handloom", image: handloom, position: "52% 55%" },
] as const;

const heroIllustrations = [
  { id: "craftsmanship", image: craftsmanship, position: "35% 60%" },
  { id: "artisan", image: artisan, position: "45% 50%" },
  { id: "technology", image: technology, position: "46% 50%" },
  { id: "markets", image: markets, position: "50% 52%" },
  { id: "export", image: exportPresentation, position: "82% 58%" },
] as const;

export async function getBrandIllustrations(collection: "showcase" | "hero" = "showcase") {
  const t = await getTranslations(collection === "hero" ? "Visuals.heroPhotos" : "Visuals.photos");
  const assets = collection === "hero" ? heroIllustrations : illustrations;
  return assets.map((illustration) => ({
    ...illustration,
    alt: t(`${illustration.id}.alt`),
    title: t(`${illustration.id}.title`),
    description: t(`${illustration.id}.description`),
  }));
}
