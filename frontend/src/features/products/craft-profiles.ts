import type { BusinessCraft } from "@/features/business/onboarding-contract";
import { categories, type ProductDetail } from "./product-contract";
import { materials, techniques, sellingUnits } from "./product-edit-contract";

export type CraftProfile = {
  category: ProductDetail["category"]; craft: ProductDetail["craft_type"];
  materials: readonly (typeof materials)[number][];
  techniques: readonly (typeof techniques)[number][];
  dimensions: readonly ("length" | "width" | "height")[];
  sellingUnits: readonly (typeof sellingUnits)[number][];
  volume: boolean; colours: boolean;
  group: "textile" | "solid" | "jewellery" | "food" | "herbal";
};

export const craftProfiles = {
  "batik": {
    "category": "textile_fabric",
    "craft": "batik",
    "materials": [
      "cotton",
      "silk",
      "linen",
      "rayon",
      "synthetic_fibre",
      "other"
    ],
    "techniques": [
      "wax_resist",
      "hand_dyeing",
      "block_printing",
      "other"
    ],
    "dimensions": [
      "length",
      "width"
    ],
    "sellingUnits": [
      "metre",
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "textile"
  },
  "handmade_textiles": {
    "category": "other_textile",
    "craft": "handloom",
    "materials": [
      "cotton",
      "silk",
      "linen",
      "wool",
      "rayon",
      "synthetic_fibre",
      "other"
    ],
    "techniques": [
      "hand_weaving",
      "hand_dyeing",
      "embroidery",
      "other"
    ],
    "dimensions": [
      "length",
      "width"
    ],
    "sellingUnits": [
      "metre",
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "textile"
  },
  "wood_carving": {
    "category": "woodcraft",
    "craft": "wood_carving",
    "materials": [
      "wood",
      "other"
    ],
    "techniques": [
      "wood_carving",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "pottery_clay": {
    "category": "ceramics_pottery",
    "craft": "pottery",
    "materials": [
      "clay",
      "other"
    ],
    "techniques": [
      "hand_building",
      "kiln_firing",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "brass_metalwork": {
    "category": "brass_metalwork",
    "craft": "metalworking",
    "materials": [
      "brass",
      "copper",
      "steel",
      "other"
    ],
    "techniques": [
      "metal_casting",
      "metal_forming",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "lacework": {
    "category": "lacework",
    "craft": "lace_making",
    "materials": [
      "cotton",
      "silk",
      "linen",
      "synthetic_fibre",
      "other"
    ],
    "techniques": [
      "lace_making",
      "embroidery",
      "other"
    ],
    "dimensions": [
      "length",
      "width"
    ],
    "sellingUnits": [
      "metre",
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "textile"
  },
  "mask_making": {
    "category": "mask_making",
    "craft": "mask_making",
    "materials": [
      "wood",
      "other"
    ],
    "techniques": [
      "mask_carving",
      "wood_carving",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "basketry_weaving": {
    "category": "basketry",
    "craft": "basket_weaving",
    "materials": [
      "cane",
      "palm_leaf",
      "reed",
      "rattan",
      "bamboo",
      "other"
    ],
    "techniques": [
      "basket_weaving",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "gem_jewellery": {
    "category": "jewellery",
    "craft": "jewellery_making",
    "materials": [
      "gold",
      "silver",
      "copper",
      "gemstone",
      "beads",
      "other"
    ],
    "techniques": [
      "jewellery_setting",
      "metal_forming",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "pair",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "jewellery"
  },
  "spices": {
    "category": "spices",
    "craft": "spice_processing",
    "materials": [
      "spice",
      "other"
    ],
    "techniques": [
      "spice_drying",
      "spice_grinding",
      "other"
    ],
    "dimensions": [],
    "sellingUnits": [
      "pack",
      "gram",
      "kilogram"
    ],
    "volume": false,
    "colours": false,
    "group": "food"
  },
  "tea": {
    "category": "tea",
    "craft": "tea_processing",
    "materials": [
      "tea_leaf",
      "herb",
      "other"
    ],
    "techniques": [
      "tea_processing",
      "other"
    ],
    "dimensions": [],
    "sellingUnits": [
      "pack",
      "gram",
      "kilogram"
    ],
    "volume": false,
    "colours": false,
    "group": "food"
  },
  "herbal_ayurvedic": {
    "category": "herbal_ayurvedic",
    "craft": "herbal_preparation",
    "materials": [
      "herb",
      "oil",
      "other"
    ],
    "techniques": [
      "herbal_preparation",
      "other"
    ],
    "dimensions": [],
    "sellingUnits": [
      "bottle",
      "pack",
      "piece"
    ],
    "volume": true,
    "colours": false,
    "group": "herbal"
  },
  "reed_rattan_bamboo": {
    "category": "reed_rattan_bamboo",
    "craft": "reed_weaving",
    "materials": [
      "reed",
      "rattan",
      "bamboo",
      "cane",
      "other"
    ],
    "techniques": [
      "reed_weaving",
      "basket_weaving",
      "other"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  },
  "other_craft": {
    "category": "other_handmade",
    "craft": "other_handmade",
    "materials": [
      "cotton",
      "silk",
      "linen",
      "rayon",
      "wool",
      "synthetic_fibre",
      "other",
      "wood",
      "clay",
      "brass",
      "copper",
      "steel",
      "silver",
      "gold",
      "gemstone",
      "beads",
      "reed",
      "rattan",
      "bamboo",
      "cane",
      "palm_leaf",
      "spice",
      "tea_leaf",
      "herb",
      "oil"
    ],
    "techniques": [
      "wax_resist",
      "hand_weaving",
      "hand_dyeing",
      "block_printing",
      "embroidery",
      "other",
      "wood_carving",
      "hand_building",
      "kiln_firing",
      "metal_casting",
      "metal_forming",
      "lace_making",
      "mask_carving",
      "basket_weaving",
      "jewellery_setting",
      "spice_drying",
      "spice_grinding",
      "tea_processing",
      "herbal_preparation",
      "reed_weaving"
    ],
    "dimensions": [
      "length",
      "width",
      "height"
    ],
    "sellingUnits": [
      "piece",
      "set"
    ],
    "volume": false,
    "colours": true,
    "group": "solid"
  }
} as const satisfies Record<BusinessCraft, CraftProfile>;

export function profileForCategory(category: string): CraftProfile {
  const configured = Object.values(craftProfiles).find(profile => profile.category === category);
  if (configured) return configured;
  if (["apparel", "accessory", "home_textile"].includes(category)) {
    return { ...craftProfiles.batik, category: category as ProductDetail["category"], craft: "other_handmade_textile" };
  }
  return { ...craftProfiles.other_craft, category: category as ProductDetail["category"],
    craft: category === "coconut_shell_craft" ? "coconut_shell_crafting" :
      category === "traditional_handicraft" ? "traditional_handicraft" : "other_handmade" };
}

export function businessCategoryOptions(primaryCrafts?: readonly BusinessCraft[], originalCategory?: ProductDetail["category"]) {
  const choices = primaryCrafts?.length
    ? primaryCrafts.map(craft => ({ value: craftProfiles[craft].category as ProductDetail["category"], craft: craft as BusinessCraft | undefined }))
    : categories.map(value => ({ value, craft: undefined as BusinessCraft | undefined }));
  if (originalCategory && !choices.some(choice => choice.value === originalCategory)) {
    choices.push({ value: originalCategory, craft: undefined });
  }
  return choices;
}
