// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  accountSnapshotSchema, businessInputSchema, districtCodes, provinceByDistrict,
} from "@/features/business/onboarding-contract";

const requiredBusiness = {
  name: "  සිත්තම්  துணி  ",
  business_type: "small_business",
  district_code: "galle",
  business_stage: "selling",
  primary_craft: "batik",
} as const;

describe("business onboarding contract", () => {
  it("normalizes edges only and serializes the backend optional defaults", () => {
    expect(businessInputSchema.parse(requiredBusiness)).toEqual({
      ...requiredBusiness, name: "සිත්තම්  துணி", sales_channels: [], objectives: [], market_experience: null,
    });
    expect(businessInputSchema.parse({ ...requiredBusiness, name: "🧵".repeat(100) }).name).toHaveLength(200);
  });

  it.each([
    { name: "" }, { name: "🧵".repeat(101) }, { name: "\ud800" },
    { business_type: "unlisted" }, { district_code: "Southern" }, { primary_craft: undefined },
    { business_stage: "new" }, { market_experience: "local" }, { sales_channels: null },
    { sales_channels: ["direct_in_person", "direct_in_person"] },
    { objectives: ["build_portfolio", "build_portfolio"] },
    { objectives: ["build_portfolio", "improve_pricing", "grow_local_sales", "find_export_markets"] },
    { owner_profile_id: "extra" }, { province_code: "southern" }, { revision: 1 },
    { onboarding_completed_at: "extra" },
  ])("rejects invalid or server-owned fields %#", (change) => {
    expect(businessInputSchema.safeParse({ ...requiredBusiness, ...change }).success).toBe(false);
  });

  it("uses the same 25 district assignments as the backend", () => {
    const backend = readFileSync(new URL("../../../backend/app/schemas/business.py", import.meta.url), "utf8");
    const groups = [...backend.matchAll(/^\s{8}"([a-z_]+)": \(([^\n]+)\),$/gm)];
    const mapping = Object.fromEntries(groups.flatMap(([, province, values]) =>
      [...values.matchAll(/"([a-z_]+)"/g)].map(([, district]) => [district, province]),
    ));
    expect(new Set(districtCodes).size).toBe(25);
    expect(provinceByDistrict).toEqual(mapping);
  });

  it("sorts arrays and distinguishes a blank answer from explicit no sales", () => {
    expect(businessInputSchema.parse({ ...requiredBusiness, objectives: ["improve_pricing", "build_portfolio"],
      market_experience: "none" })).toMatchObject({ objectives: ["build_portfolio", "improve_pricing"], market_experience: "none" });
  });

  it("rejects inconsistent account completion state", () => {
    expect(accountSnapshotSchema.safeParse({
      id: "22b2bee8-5564-4887-8969-11b4fa46da42", profile: null, business: null, onboarding_status: "complete",
    }).success).toBe(false);
  });
});
