import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("includes enabled classes and omits disabled classes", () => {
    expect(cn("flex", false, { "items-center": true, block: false })).toBe(
      "flex items-center",
    );
  });

  it("gives the caller's Tailwind spacing override precedence", () => {
    expect(cn("px-2 text-sm", "px-6")).toBe("text-sm px-6");
  });
});
