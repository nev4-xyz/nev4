"use client";

import Link from "next/link";
import { CHAIN } from "@/config/brand";
import { purseLive } from "@/config/contracts";
import { CountUp } from "@/components/site/CountUp";
import { gwei, useChain } from "@/components/site/useChain";

/** The announcement pill above the hero headline: live Elysium head block and gas, plus whether the purse is deployed. */
export function LivePill() {
  const { snap, error } = useChain();
  return (
    <Link href="/api/proof" className="pill" data-testid="live-pill" prefetch={false}>
      <span className={`live ping ${error ? "off" : ""}`} aria-hidden="true" />
      <span>
        {CHAIN.name} block {snap?.block ? <CountUp value={snap.block} /> : error ? "unreachable" : "…"} · gas {gwei(snap?.gasPriceWei ?? null)} gwei ·{" "}
        {purseLive() ? `${snap?.purse?.jobs ?? "…"} jobs on chain` : "purse not deployed yet"}
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
