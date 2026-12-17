import { ActorAuthPage } from "@/features/auth/components/actor-pages";

export default async function Page({ params }: { params: Promise<{ portal: string }> }) {
  return <ActorAuthPage portal={(await params).portal} register />;
}
