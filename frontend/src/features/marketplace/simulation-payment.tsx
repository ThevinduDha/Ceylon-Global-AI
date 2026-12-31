"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { orderSchema, type Order } from "./contract";

type Outcome = "success" | "failed" | "cancelled";
const outcomes: Outcome[] = ["success", "failed", "cancelled"];

export function SimulationPayment({ order, onComplete, enabled = true }: { order: Order; onComplete?: (order: Order) => void; enabled?: boolean }) {
  const t = useTranslations("Marketplace");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState<Outcome | null>(null);
  const [completed, setCompleted] = useState<Order | null>(null);
  const sending = useRef(false);
  const current = completed ?? order;
  if (current.payment_mode !== "simulation") return null;
  async function simulate(outcome: Outcome) {
    if (sending.current || (uncertain && uncertain !== outcome)) return;
    sending.current = true; setBusy(true);
    try {
      const response = await fetch("/api/marketplace?action=simulate&id=" + order.reference, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outcome }),
      });
      if (!response.ok) throw new Error();
      const result = orderSchema.parse(await response.json());
      const expected = outcome === "success" ? "verified" : outcome;
      if (result.reference !== order.reference || result.payment_mode !== "simulation" || result.payment_status !== expected) throw new Error();
      setCompleted(result); setUncertain(null); onComplete?.(result); router.refresh();
    } catch { setUncertain(outcome); }
    finally { sending.current = false; setBusy(false); }
  }
  return <section className="space-y-3 rounded-md border border-accent/60 bg-accent/10 p-4" aria-label={t("simulationTitle")}>
    <h3 className="font-semibold">{t("simulationTitle")}</h3>
    <p className="text-sm">{t("simulationNotice")}</p>
    {current.payment_status === "pending" && !enabled ? <p className="text-sm">{t("simulationUnavailable")}</p> : current.payment_status === "pending" ? <>
      {uncertain && <p role="alert" className="text-sm">{t("simulationRetry")}</p>}
      <div className="flex flex-wrap gap-2">
        {outcomes.map(outcome => <Button key={outcome} variant={outcome === "success" ? "default" : "outline"}
          className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy || Boolean(uncertain && uncertain !== outcome)}
          onClick={() => void simulate(outcome)}>{t("simulate_" + outcome)}</Button>)}
      </div>
      {busy && <p role="status" className="text-sm">{t("simulationSaving")}</p>}
    </> : <p role="status" className="font-medium">{t("simulation_" + current.payment_status)}</p>}
  </section>;
}
