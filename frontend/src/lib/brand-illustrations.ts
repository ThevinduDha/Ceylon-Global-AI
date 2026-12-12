import { getTranslations } from "next-intl/server";
import batik from "../../public/images/brand/luxury-batik.webp";
import craft from "../../public/images/brand/artisan-craftsmanship.webp";
import handloom from "../../public/images/brand/premium-handloom.webp";

const illustrations = [
  { id: "batik", image: batik, position: "78% 50%" },
  { id: "craft", image: craft, position: "60% 55%" },
  { id: "handloom", image: handloom, position: "52% 55%" },
] as const;

export async function getBrandIllustrations() {
  const t = await getTranslations("Visuals.photos");
  return illustrations.map((illustration) => ({
    ...illustration,
    alt: t(`${illustration.id}.alt`),
    title: t(`${illustration.id}.title`),
    description: t(`${illustration.id}.description`),
  }));
}
