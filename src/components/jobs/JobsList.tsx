"use client";

import Link from "next/link";
import { CHAIN, explorerAddress, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { useJson } from "@/lib/useJson";
import { amountText, type JobView } from "@/lib/purse";
import { useWallet } from "@/components/wallet/WalletProvider";

type Answer = { deployed: boolean; total: number; jobs: JobView[]; readAt?: number };

export function JobsList() {
  const { data, error } = useJson<Answer>(purseLive() ? "/api/jobs" : null, 20_000);
  const w = useWallet();
  if (!purseLive())
    return (
      <div className="callout warn" data-testid="jobs-not-deployed">
        {CONTRACT_NAME} is not deployed on {CHAIN.name} yet, so no job exists anywhere. Once the owner deploys it, every job opened by any wallet appears here, read from the chain. Until then you can run the <Link href="/check">accept check</Link> (it executes the contract&apos;s bytecode on {CHAIN.name}) and see the exact call a job will send on <Link href="/jobs/new">Open a job</Link>.
      </div>
    );
  if (error && !data) return <p className="callout bad">The chain could not be read right now. Try again in a minute.</p>;
  if (!data) return <p className="hint"><span className="spin-braille" /> Reading {CHAIN.name}…</p>;
  if (data.jobs.length === 0)
    return (
      <p className="callout">
        No job has been opened yet. <Link href="/jobs/new">Open the first one</Link>.
      </p>
    );
  const mine = (j: JobView) => !!w.address && (j.operator.toLowerCase() === w.address.toLowerCase() || j.agent.toLowerCase() === w.address.toLowerCase());
  return (
    <div data-testid="jobs-list">
      <p className="hint" style={{ marginBottom: 12 }}>
        {data.total} job{data.total === 1 ? "" : "s"} in{" "}
        <a href={`${explorerAddress(CONTRACTS.purse)}?tab=logs`} target="_blank" rel="noreferrer">
          {CONTRACT_NAME}
        </a>
        ; newest 30 shown{data.readAt ? `, read ${new Date(data.readAt).toLocaleTimeString()}` : ""}.
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Job</th>
              <th>Status</th>
              <th>Operator</th>
              <th className="r">Cap</th>
              <th className="r">Spent</th>
              <th className="r">Escrow</th>
              <th className="r">Held</th>
              <th className="r">Net</th>
            </tr>
          </thead>
          <tbody>
            {data.jobs.map((j) => (
              <tr key={j.id}>
                <td>
                  <Link href={`/jobs/${j.id}`}>#{j.id}</Link>
                  {mine(j) ? <span className="tag ok" style={{ marginLeft: 8 }}>yours</span> : null}
                </td>
                <td>
                  <span className={`tag ${j.status === "Open" ? "ok" : j.status === "Failed" ? "no" : ""}`}>{j.status}</span>
                </td>
                <td className="mono">{shortAddress(j.operator)}</td>
                <td className="r num">{amountText(j.token, j.cap)}</td>
                <td className="r num">{amountText(j.token, j.spent)}</td>
                <td className="r num">{amountText(j.token, j.balance)}</td>
                <td className="r num">{j.heldCount}</td>
                <td className={`r num ${BigInt(j.net) < 0n ? "bad" : ""}`}>{j.status === "Open" ? "open" : amountText(j.token, j.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>Amounts in each job&apos;s asset (HYPE unless the job names a token). Net = reward paid on-chain + reward declared − spent.</p>
    </div>
  );
}
