import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { buttonVariants } from "@/components/ui/button";
import { productImageHref } from "@/features/products/product-contract";
import { ProductPhoto } from "@/features/products/product-media";
import type { PortfolioImage, PortfolioPreview as Preview } from "./portfolio-contract";

function Photo({ image, alt, fallback, cover = false }: { image: PortfolioImage | null; alt: string; fallback: string; cover?: boolean }) {
  return <ProductPhoto key={image?.image_id} src={image ? productImageHref(image.product_id, image.image_id) : undefined}
    alt={image?.alt_text ?? alt} unavailable={fallback} fit="contain" eager={cover}
    className={cover ? "aspect-[16/9] rounded-md" : "aspect-[4/5] rounded-md"} sizes={cover ? "100vw" : "(min-width: 768px) 38vw, 100vw"} />;
}

export async function PortfolioPreview({ preview }: { preview: Preview }) {
  const t = await getTranslations("Portfolio");
  const p = await getTranslations("Products");
  const { candidate, issues } = preview;
  const issueCounts = new Map<(typeof issues)[number]["code"], number>();
  for (const issue of issues) issueCounts.set(issue.code, (issueCounts.get(issue.code) ?? 0) + 1);
  return <div className="mx-auto max-w-6xl space-y-7">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
      <p className="text-sm font-semibold">{t("privatePreview")}</p>
      <Link href="/portfolio" prefetch={false} className={buttonVariants({ variant: "outline", className: "min-h-11 whitespace-normal" })}>{t("back")}</Link>
    </div>
    {issueCounts.size > 0 && <aside aria-label={t("readiness")} className="border-s-2 border-accent bg-muted/60 px-4 py-3">
      <h2 className="font-semibold">{t("readiness")}</h2>
      <ul className="mt-1 list-disc ps-4 text-sm text-muted-foreground">
        {[...issueCounts].map(([code, count]) => <li key={code}>{t("issues." + code, { count })}</li>)}
      </ul>
    </aside>}
    <article className="space-y-8 md:space-y-12">
      <header className="grid items-center gap-5 border-b pb-7 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-primary">{candidate.business_name}</p>
          <h1 className="atelier-display text-[clamp(2rem,5vw,4rem)]/tight">{candidate.title ?? t("missingTitle")}</h1>
          {candidate.introduction && <p className="max-w-prose whitespace-pre-line text-base/relaxed text-muted-foreground">{candidate.introduction}</p>}
        </div>
        {candidate.cover_image && <Photo image={candidate.cover_image} alt={candidate.title ?? ""} fallback={t("noPhoto")} cover />}
      </header>
      <section aria-labelledby="buyer-collection" className="space-y-4">
        <h2 className="atelier-display text-3xl" id="buyer-collection">{t("collection")}</h2>
        {!candidate.items.length && <p className="text-muted-foreground">{t("noItems")}</p>}
        <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {candidate.items.map((item, index) => <li key={index} className="min-w-0 space-y-3 border-b pb-5">
            <Photo image={item.image} alt={item.name} fallback={t("noPhoto")} />
            <p className="text-xs text-muted-foreground">{p("categories." + item.category)} · {p("crafts." + item.craft_type)}</p>
            <h3 className="atelier-display text-2xl">{item.name}</h3>
            {item.description && <p className="whitespace-pre-line text-sm/relaxed text-muted-foreground">{item.description}</p>}
          </li>)}
        </ol>
      </section>
    </article>
  </div>;
}
