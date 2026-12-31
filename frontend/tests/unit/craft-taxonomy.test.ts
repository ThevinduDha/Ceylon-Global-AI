import { expect, it } from "vitest";
import { artisanSummary, galleryPage } from "@/features/dashboard/actor-contract";
import { galleryParams, galleryQuery } from "@/features/dashboard/buyer-gallery";
import { descriptionRequest, publicPortfolioSchema } from "@/features/portfolio/portfolio-contract";
import { productInputSchema } from "@/features/products/product-edit-contract";
import { categories, crafts, productDetailSchema, statuses } from "@/features/products/product-contract";
import { reviewRequestSchema } from "@/features/products/studio/studio-contract";
import { analysisEligibility, embeddingEligibility } from "@/features/products/studio/studio-workflow";
import { product } from "../fixtures/product-studio";

const examples = [
  ["woodcraft", "wood_carving"], ["ceramics_pottery", "pottery"], ["ceramics_pottery", "ceramics"],
  ["jewellery", "jewellery_making"], ["basketry", "basket_weaving"],
  ["coconut_shell_craft", "coconut_shell_crafting"], ["traditional_handicraft", "traditional_handicraft"],
  ["other_handmade", "other_handmade"],
] as const;

it.each(examples)("keeps %s/%s valid across editing, filtering, public delivery and human review", (category, craft) => {
  const handmade = { ...product, category, craft_type: craft };
  expect(productInputSchema.safeParse({ name: "Fictional craft", category, craft_type: craft }).success).toBe(true);
  expect(productDetailSchema.safeParse(handmade).success).toBe(true);
  const query = galleryParams(galleryQuery({ category, craft }));
  expect(query.get("category")).toBe(category);
  expect(query.get("craft")).toBe(craft);
  const image = { asset_id: product.images[0].id, width: 480, height: 320, alt_text: null };
  const item = { kind: "product", target: product.id, slug: "artisan-0123456789abcdef", name: "Fictional craft",
    business_name: "Fictional workshop", category, craft_type: craft, image, has_contact: false, saved: false };
  expect(galleryPage.safeParse({ items: [item], next_page: null }).success).toBe(true);
  expect(publicPortfolioSchema.safeParse({ slug: item.slug, title: "Fictional collection", introduction: "Fixture only",
    business_name: item.business_name, cover_image: image,
    items: [{ name: item.name, description: null, category, craft_type: craft, image }] }).success).toBe(true);
  expect(descriptionRequest.safeParse({ language: "en", craft, category, confirmed: true }).success).toBe(true);
  expect(reviewRequestSchema.safeParse({ expected_review_revision: 0, decisions: {
    category: { action: "correct", value: category }, craft_type: { action: "correct", value: craft },
  } }).success).toBe(true);
  expect(analysisEligibility(handmade, handmade.images[0].id, false)).toBe("errors.outsidePilot");
  expect(embeddingEligibility(handmade, null, null)).toBe("errors.outsidePilot");
});

it("accepts the expanded category/status summary without silently dropping dashboard data", () => {
  const catalogue = categories.flatMap(category => statuses.map(status => ({ category, status, count: 1 })));
  const data = { catalogue, studio: [], readiness: null, trade: null };
  expect(catalogue.length).toBeGreaterThan(15);
  expect(artisanSummary.safeParse(data).success).toBe(true);
  expect(artisanSummary.safeParse({ ...data, catalogue: [...catalogue, catalogue[0]] }).success).toBe(false);
});

it("preserves original codes and rejects unknown category/craft query values", () => {
  expect(categories).toEqual(expect.arrayContaining(["textile_fabric", "apparel", "accessory", "home_textile", "other_textile"]));
  expect(crafts).toEqual(expect.arrayContaining(["batik", "handloom", "other_handmade_textile"]));
  expect(galleryQuery({ category: "unreviewed", craft: "unreviewed" })).toMatchObject({ category: undefined, craft: undefined });
  expect(productInputSchema.safeParse({ name: "Fictional craft", category: "woodcraft", craft_type: "unreviewed" }).success).toBe(false);
});
