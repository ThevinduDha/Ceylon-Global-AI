import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSupabaseConfig } from "@/lib/supabase/config";

const url = "https://crafts.example.invalid";
const publishableKey = "sb_publishable_" + "fixture";

describe("Supabase browser configuration", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", ` ${url}/ `);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", ` ${publishableKey} `);
  });

  it("returns a normalized HTTPS origin and publishable key", () => {
    expect(getSupabaseConfig()).toEqual({ url, publishableKey });
  });

  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"])(
    "gives a setup error when %s is missing",
    (name) => {
      vi.stubEnv(name, undefined);
      expect(getSupabaseConfig).toThrow(/Set the Supabase URL and publishable key/);
    },
  );

  it.each([`http://crafts.example.invalid`, `${url}/rest/v1`])(
    "rejects an invalid project origin",
    (invalidUrl) => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", invalidUrl);
      expect(getSupabaseConfig).toThrow(/^NEXT_PUBLIC_SUPABASE_URL must be an HTTPS project origin\.$/);
    },
  );

  it.each(["sb_secret_" + "fixture", "legacy-fixture"])(
    "rejects a key in an unsupported format without echoing it",
    (invalidKey) => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", invalidKey);
      expect(getSupabaseConfig).toThrow(
        /^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a modern publishable key\.$/,
      );
    },
  );
});
