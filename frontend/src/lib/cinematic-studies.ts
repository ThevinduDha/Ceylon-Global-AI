import { getTranslations } from "next-intl/server";

import ancient from "@/assets/cinematic/ancient-royal-ceylon.webp";
import trade from "@/assets/cinematic/historic-global-trade.webp";
import ocean from "@/assets/cinematic/pearl-indian-ocean.webp";
import gallery from "@/assets/cinematic/royal-craft-gallery.webp";
import traditions from "@/assets/cinematic/timeless-traditions.webp";

const scenes = [
  { id: "ancient", image: ancient, position: "62% 45%", mobilePosition: "74% 42%" },
  { id: "ocean", image: ocean, position: "67% 48%", mobilePosition: "78% 41%" },
  { id: "gallery", image: gallery, position: "70% 48%", mobilePosition: "73% 39%" },
  { id: "trade", image: trade, position: "65% 48%", mobilePosition: "69% 43%" },
  { id: "traditions", image: traditions, position: "68% 46%", mobilePosition: "74% 44%" },
] as const;

export async function getCinematicStudies() {
  const t = await getTranslations("BrandFoundation.scenes");
  return scenes.map((scene) => ({
    ...scene,
    title: t(`${scene.id}.title`),
    description: t(`${scene.id}.description`),
  }));
}
