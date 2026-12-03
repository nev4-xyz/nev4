import { readFileSync } from "node:fs";
import path from "node:path";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, purseLive } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/sdk",
  title: "Agent SDK | NEV4",
  description: `Let an AI agent pay for data and compute from a NEV4 job on ${CHAIN.name}: canAccept, checkSpend and spend with viem from Node, plus the raw calls for any language.`,
});

const SNIPPET = `import { createPublicClient, createWalletClient, http, parseEther, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const purse = "${purseLive() ? CONTRACTS.purse : "0x… (NevfourJobPurse, published here once deployed)"}";
const job = 1n;                       // the id the operator gave the agent
const provider = "0x…";               // must be on the job's allow-list
const amount = parseEther("0.02");    // HYPE

// 1. Before starting: does the whole estimate fit?
const [accept] = await pub.readContract({ address: purse, abi, functionName: "canAccept", args: [job, parseEther("0.06")] });
if (!accept) return skip();

// 2. Before each purchase: what would happen? 0 = pay, limit bits = held, other bits = refused
const bits = await pub.readContract({ address: purse, abi, functionName: "checkSpend", args: [job, agent.address, provider, amount] });

// 3. Pay the provider straight from the job's escrow
await wallet.writeContract({
  address: purse, abi, functionName: "spend",
  args: [job, provider, amount, 1 /* 0 data, 1 compute, 2 other */, stringToHex("gpu run 1", { size: 32 })],
});`;

export default function SdkPage() {
  let example = "";
  try {
    example = readFileSync(path.join(process.cwd(), "examples", "agent.mjs"), "utf8");
  } catch {
    example = "";
  }
  return (
    <>
      <PageHead kicker="Agent SDK" title="Spend from the agent's own process.">
        <p className="lead">The agent never needs this website. It holds the job&apos;s agent key and talks to NevfourJobPurse on {CHAIN.name} directly. These are the three calls.</p>
      </PageHead>
      <div className="wrap sec-tight stack">
        <section className="panel">
          <h2 className="h3">With viem (Node 20+)</h2>
          <pre className="code" style={{ marginTop: 14 }} data-testid="sdk-snippet">
            {SNIPPET}
          </pre>
        </section>
        <section className="cols3" style={{ gap: 16 }}>
          {[
            ["canAccept(job, estimate)", "view", "(accept, headroom, balance, marginIfEstimate). Accept when the estimate fits under the cap minus what is already spent."],
            ["checkSpend(job, agent, provider, amount)", "view", "Reason bits for this exact spend. 0 means it pays; only limit bits means it would be held; anything else reverts."],
            ["spend(job, provider, amount, kind, memo)", "write", "Agent key only. Pays the provider from the escrow, or records SpendHeld and returns (false, reasons) without moving funds."],
          ].map(([f, t, d]) => (
            <div key={f} className="card">
              <p className="mono" style={{ margin: 0, fontSize: 13, wordBreak: "break-word" }}>
                {f} <span className="tag">{t}</span>
              </p>
              <p className="body" style={{ marginTop: 10, fontSize: 14.5 }}>
                {d}
              </p>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2 className="h3">The full example in the repository</h2>
          <p className="hint" style={{ marginTop: 6 }}>
            examples/agent.mjs: <span className="mono">npm run agent -- check 0.02 0xProvider</span> reads only; <span className="mono">spend</span> needs AGENT_PRIVATE_KEY in the environment (never commit it).
          </p>
          {example ? (
            <pre className="code" style={{ marginTop: 12, maxHeight: 520, overflow: "auto" }}>
              {example}
            </pre>
          ) : null}
        </section>
        <section className="panel">
          <h2 className="h3">Any other language</h2>
          <p className="body" style={{ marginTop: 10, fontSize: 15 }}>
            The ABI is in src/lib/contracts/artifacts.json. Chain id {CHAIN.id}, RPC {CHAIN.publicRpc}, gas in HYPE. Read with eth_call, write with a signed EIP-1559 transaction from the agent key. Watch your job with eth_getLogs filtered on topic1 = the job id.
          </p>
        </section>
      </div>
    </>
  );
}
