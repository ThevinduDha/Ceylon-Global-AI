import { expect, it } from "vitest";
import { craftCodes, businessInputSchema, matchesBusinessInput } from "@/features/business/onboarding-contract";
import { businessCategoryOptions, craftProfiles } from "@/features/products/craft-profiles";
import { productInputSchema, materials, techniques, sellingUnits } from "@/features/products/product-edit-contract";

it("provides a valid category, inferred craft and field vocabulary for all fourteen business crafts", () => {
  expect(craftCodes).toHaveLength(14);
  expect(Object.keys(craftProfiles).sort()).toEqual([...craftCodes].sort());
  for (const craft of craftCodes) {
    const profile = craftProfiles[craft];
    expect(productInputSchema.safeParse({ name: "Fictional item", category: profile.category, craft_type: profile.craft }).success).toBe(true);
    expect(profile.materials.every(value => (materials as readonly string[]).includes(value))).toBe(true);
    expect(profile.techniques.every(value => (techniques as readonly string[]).includes(value))).toBe(true);
    expect(profile.sellingUnits.every(value => (sellingUnits as readonly string[]).includes(value))).toBe(true);
  }
});

it("limits categories to selected business crafts and preserves an existing legacy category", () => {
  expect(businessCategoryOptions(["wood_carving", "tea"]).map(option => option.value)).toEqual(["woodcraft", "tea"]);
  expect(businessCategoryOptions(["wood_carving"], "accessory").map(option => option.value)).toEqual(["woodcraft", "accessory"]);
});

it("keeps food measurements and processing options distinct from textile and liquid fields", () => {
  expect(craftProfiles.tea.dimensions).toEqual([]);
  expect(craftProfiles.spices.colours).toBe(false);
  expect(craftProfiles.herbal_ayurvedic.volume).toBe(true);
  expect(craftProfiles.wood_carving.materials).not.toContain("cotton");
  expect(craftProfiles.gem_jewellery.sellingUnits).toContain("pair");
});

it("compares a legacy single-craft business with its normalized saved equivalent", () => {
  const input = businessInputSchema.parse({ name: "Fictional studio", business_type: "small_business", district_code: "galle", business_stage: "selling", primary_craft: "batik" });
  expect(matchesBusinessInput(input, { ...input, primary_crafts: ["batik"], other_craft_detail: null })).toBe(true);
});
