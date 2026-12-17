"use server";

import { revalidatePath } from "next/cache";

import { accountSession } from "@/features/auth/server/account";
import { actorAccessEnabled, actorDashboardApi } from "@/features/auth/server/actor";
import { showcaseSlugSchema } from "@/features/portfolio/portfolio-contract";
import { z } from "zod";
import { galleryKind } from "./actor-contract";

type SaveResult = "idle" | "saved" | "removed" | "unavailable" | "error";

export async function changeBuyerSave(kind: unknown, target: unknown, save: boolean): Promise<SaveResult> {
  if (!actorAccessEnabled() || !galleryKind.safeParse(kind).success || typeof save !== "boolean"
    || !(kind === "artisan" ? showcaseSlugSchema : z.uuidv4()).safeParse(target).success) return "error";
  const session = await accountSession();
  if (session.status !== 200) return "error";
  try {
    const response = await actorDashboardApi(session.token, `/me/buyer/saved/${kind}/${target}`, save ? "PUT" : "DELETE");
    if (response.status === 404) {
      revalidatePath("/buyer/dashboard");
      return "unavailable";
    }
    if (response.status !== 204) return "error";
  } catch {
    return "error";
  }
  revalidatePath("/buyer/dashboard");
  return save ? "saved" : "removed";
}
