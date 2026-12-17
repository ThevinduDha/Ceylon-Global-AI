import { getTranslations } from "next-intl/server";
import { AuthIntl } from "@/features/auth/components/auth-intl";

import { PublicAuthHeader } from "@/features/auth/components/public-auth-header";
import { ActorPortals } from "@/features/landing/components/actor-portals";

export async function generateMetadata() {
  const t = await getTranslations("Portals");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  return (
    <div className="premium-surface min-h-dvh bg-background">
      <PublicAuthHeader />
      <main>
        <AuthIntl><ActorPortals standalone /></AuthIntl>
      </main>
    </div>
  );
}
