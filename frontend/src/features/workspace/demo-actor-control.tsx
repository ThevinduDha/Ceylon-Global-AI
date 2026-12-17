"use client";

import { ArrowRightLeft } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { isAccountDestination } from "@/features/auth/account-destination";
import { submit } from "@/features/auth/components/live-auth";
import { announceDemoSessionChange } from "./demo-history-guard";

type Actor = "artisan" | "buyer" | "operator";
const subscribe = () => () => {};

export function DemoActorControl({ title, description, progress, failure, reload, close, choices }: {
  title: string; description: string; progress: string; failure: string; reload: string; close: string;
  choices: { actor: Actor; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ready" | "switching" | "failed">("ready");
  const ready = useSyncExternalStore(subscribe, () => true, () => false);

  async function changeActor(portal: Actor) {
    if (state !== "ready") return;
    setState("switching");
    const result = await submit<{ portal: Actor }, { destination: unknown }>("switch_demo_actor", { portal });
    announceDemoSessionChange();
    if (result?.status === "success" && isAccountDestination(result.result?.destination)) {
      window.location.replace(result.result.destination);
      return;
    }
    setState("failed");
  }

  return <Dialog open={open} onOpenChange={(next) => { if (state === "ready") setOpen(next); }}>
    <DialogTrigger render={<Button variant="outline" size="icon" />} aria-label={title} title={title} disabled={!ready}
      className="shrink-0 gap-2 xl:h-11 xl:w-auto xl:px-3">
      <ArrowRightLeft aria-hidden="true" /> <span className="hidden xl:inline">{title}</span>
    </DialogTrigger>
    <DialogContent showCloseButton={false} className={state === "ready" ? undefined : "shadow-[0_0_0_150vmax_var(--background)]"}>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      {state === "ready" && <div className="grid gap-2">
        {choices.map(({ actor, label }) => <Button key={actor} variant="outline" className="min-h-11 justify-start"
          onClick={() => void changeActor(actor)}>{label}</Button>)}
        <DialogClose render={<Button variant="ghost" />} className="min-h-11">{close}</DialogClose>
      </div>}
      {state === "switching" && <p role="status" className="font-medium">{progress}</p>}
      {state === "failed" && <>
        <p role="alert" className="font-medium text-destructive">{failure}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>{reload}</Button>
      </>}
    </DialogContent>
  </Dialog>;
}
