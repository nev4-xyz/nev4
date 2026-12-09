import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, purseLive } from "@/config/contracts";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} An operator opens a job on ${CHAIN.name} with the reward it pays and the minimum margin to keep; the difference is a hard spending cap. The operator escrows the spend budget in HYPE (or an ERC-20), names one agent key and an allow-list of data and compute providers. The agent key pays providers straight from the escrow with spend(job, provider, amount, kind, memo); any spend that would pass the cap, the per-spend limit or the escrow balance, or that names a provider outside the list, is held: recorded as SpendHeld and not paid. canAccept(job, estimate) answers the accept/skip question before any work starts. The operator can withdraw unspent funds at any time and closes the job with its outcome; failed jobs keep their costs on record. NevfourJobPurse has no owner, admin, fee or upgrade path. The token is not needed for any of this; ${BRAND.symbol} job credits are a Concept.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas HYPE`,
    `Open a job: ${BRAND.url}/jobs/new`,
    `Accept/skip check (runs the contract's quote() on ${CHAIN.name}): ${BRAND.url}/check and ${BRAND.url}/api/quote?reward=<wei>&margin=<wei>&estimate=<wei>`,
    `Jobs (JSON): ${BRAND.url}/api/jobs and ${BRAND.url}/api/job/<id>`,
    `Agent SDK (Node, viem): ${BRAND.url}/sdk`,
    `Docs: ${BRAND.url}/docs`,
    `Proof of deployment: ${BRAND.url}/api/proof`,
    `Health: ${BRAND.url}/api/health`,
    `NevfourJobPurse: ${purseLive() ? CONTRACTS.purse : "not deployed yet"}`,
    `${BRAND.symbol} token: ${TOKEN.isLive ? `${BRAND.ca} (${TOKEN.explorerUrl}), the only address of the token` : "address not published yet"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
