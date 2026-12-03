"use client";

import { useEffect, useState } from "react";
import { parseHype, quote } from "@/lib/purse";

/*
 * The accept/skip rule for three typed HYPE amounts. The browser computes it at once (same arithmetic as NevfourCapMath), then
 * /api/quote asks the contract's own quote() on Elysium (the deployed purse, or this build's bytecode through an eth_call state
 * override before deployment). Both answers are shown; "contract agrees" only when they match.
 */

export type ChainQuote = { cap: string; accept: boolean; marginIfEstimate: string; ranOn: string; address: string; block: number | null };

export function useQuote(rewardText: string, marginText: string, estimateText: string) {
  const reward = parseHype(rewardText);
  const margin = parseHype(marginText);
  const estimate = parseHype(estimateText);
  let local: ReturnType<typeof quote> | null = null;
  let inputError: string | null = null;
  if (reward === null || margin === null || estimate === null) inputError = "Type plain HYPE amounts, e.g. 0.1";
  else if (reward === 0n) inputError = "The reward must be above zero.";
  else if (margin > reward) inputError = "The margin to keep cannot be larger than the reward.";
  else local = quote(reward, margin, estimate);

  const key = local ? `${reward}:${margin}:${estimate}` : null;
  const [chain, setChain] = useState<{ key: string; value: ChainQuote | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    const [r, m, e] = key.split(":");
    const t = window.setTimeout(() => {
      fetch(`/api/quote?reward=${r}&margin=${m}&estimate=${e}`, { signal: ctrl.signal, cache: "no-store" })
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as (ChainQuote & { error?: string }) | null;
          if (!res.ok || !body || body.error) throw new Error(body?.error ?? `HTTP ${res.status}`);
          setChain({ key, value: body, error: null });
        })
        .catch((err: unknown) => {
          if ((err as { name?: string }).name === "AbortError") return;
          setChain({ key, value: null, error: err instanceof Error ? err.message : "The chain could not be reached." });
        });
    }, 350);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [key]);

  const onChain = chain && chain.key === key ? chain : null;
  const agrees = !!(onChain?.value && local && onChain.value.cap === local.cap.toString() && onChain.value.accept === local.accept && onChain.value.marginIfEstimate === local.marginIfEstimate.toString());
  return { reward, margin, estimate, local, inputError, onChain, agrees, loading: !!key && !onChain };
}
