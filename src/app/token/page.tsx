import { BRAND, CHAIN, LAUNCHPAD, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { PageHead } from "@/components/site/PageHead";
import { CaBox } from "@/components/site/CaCopy";
import { pageMeta } from "@/lib/seo";
import { TILE_SRC } from "@/config/brandAssets";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | NEV4`,
  description: `${BRAND.symbol}, the NEV4 token on ${CHAIN.name}: contract address, explorer and chart links, and Token features (Concept). Job purses work without it.`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  const buy = buyUrl();
  return (
    <>
      <PageHead kicker="Token" title={`${BRAND.symbol} on ${CHAIN.name}.`}>
        <p className="lead">The {BRAND.symbol} token. NEV4 works without it: opening, funding, spending and closing a job need only HYPE for gas and a budget in HYPE or USDC.</p>
      </PageHead>
      <div className="wrap sec-tight stack">
        <section className="panel">
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <img src={TILE_SRC} alt={`${BRAND.symbol} token logo`} width={56} height={56} style={{ flex: "none" }} data-testid="token-logo" />
            <h2 className="h3">Contract address</h2>
          </div>
          <p className="muted" style={{ fontSize: 14, marginTop: 12 }}>
            The only address this site will ever show. {TOKEN.isLive ? (LAUNCHPAD.name ? `Launchpad: ${LAUNCHPAD.name}.` : "Address published; check it on the explorer before you trade. Any other token using the name is not ours.") : "Address not published yet. Any token using the name before this page shows an address is not ours."}
          </p>
          <CaBox testid="ca-token" />
          <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
            {buy ? (
              <a className="btn btn-light btn-sm" href={buy} target="_blank" rel="noreferrer">
                Open on {LAUNCHPAD.name}
              </a>
            ) : null}
            {TOKEN.explorerUrl ? (
              <a className={`btn ${buy ? "btn-outline" : "btn-light"} btn-sm`} href={TOKEN.explorerUrl} target="_blank" rel="noreferrer">
                Token on the {CHAIN.name} explorer
              </a>
            ) : (
              <span className="btn btn-outline btn-sm" aria-disabled="true">
                Links once the address is published
              </span>
            )}
            {chart ? (
              <a className="btn btn-outline btn-sm" href={chart} target="_blank" rel="noreferrer">
                Chart on DEXTools
              </a>
            ) : null}
          </div>
        </section>
        <section className="panel">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <h2 className="h3">Token features</h2>
            <span className="tag hold">Concept</span>
          </div>
          <ul className="body" style={{ marginTop: 10, paddingLeft: 18, fontSize: 15, display: "grid", gap: 6 }}>
            <li>Job credits: fund a job&apos;s budget in {BRAND.symbol} job credits instead of HYPE. Not built; the purse has no {BRAND.symbol} code path today.</li>
            <li>Until then every job is funded in HYPE or USDC (or another ERC-20 the operator picks, through the SDK), and every unit is on chain.</li>
          </ul>
          <p className="muted" style={{ fontSize: 13 }}>No price, return or listing is promised. Not financial advice. Not affiliated with any exchange or launchpad.</p>
        </section>
      </div>
    </>
  );
}
