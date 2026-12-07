export function getSupabaseConfig() {
  const local = process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH === "1";
  const url = (local ? process.env.NEXT_PUBLIC_LOCAL_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const publishableKey = (local ? process.env.NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim();

  if (!url || !publishableKey) {
    throw new Error("Set the Supabase URL and publishable key in frontend/.env.local.");
  }

  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a modern publishable key.");
  }

  if (local) {
    if (process.env.NODE_ENV !== "development" || url !== "http://127.0.0.1:54321") {
      throw new Error("Local Auth requires the approved loopback gateway in development.");
    }
    return { url, publishableKey };
  }

  let origin: URL;
  try {
    origin = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTPS project origin.");
  }
  if (
    !url.toLowerCase().startsWith("https://") ||
    url.includes("\\") ||
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTPS project origin.");
  }

  return { url: origin.origin, publishableKey };
}
