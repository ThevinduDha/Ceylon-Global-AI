import { getTranslations } from "next-intl/server";

import { PublicAuthHeader } from "@/features/auth/components/public-auth-header";
import { ActorPortals } from "@/features/landing/components/actor-portals";

export async function generateMetadata() {
  const t = await getTranslations("Portals");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  return (
    <>
      <PublicAuthHeader />
      <main>
        <ActorPortals standalone />
      </main>
    </>
  );
}
