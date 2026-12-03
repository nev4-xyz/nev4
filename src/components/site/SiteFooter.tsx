import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, purseLive } from "@/config/contracts";
import { Mark } from "@/components/site/Mark";

export function SiteFooter() {
  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="ftr-grid">
          <div>
            <Link href="/" className="brand" aria-label={`${BRAND.name} home`}>
              <Mark size={20} className="good" />
              <span className="wordmark">{BRAND.name}</span>
            </Link>
            <p className="muted" style={{ marginTop: 16, maxWidth: 340, lineHeight: 1.6 }}>
              {BRAND.slogan} Jobs, spends and reports work without the token; gas is {CHAIN.nativeSymbol}. Not financial advice.
            </p>
          </div>
          <div>
            <h5>Product</h5>
            <ul>
              <li>
                <Link href="/jobs/new">Open a job</Link>
              </li>
              <li>
                <Link href="/jobs">Jobs on chain</Link>
              </li>
              <li>
                <Link href="/check">Accept check</Link>
              </li>
              <li>
                <Link href="/sdk">Agent SDK</Link>
              </li>
            </ul>
          </div>
          <div>
            <h5>Proof</h5>
            <ul>
              <li>
                <a href="/api/proof">/api/proof</a>
              </li>
              <li>
                <a href="/api/health">/api/health</a>
              </li>
              <li>
                <a href="/llms.txt">llms.txt</a>
              </li>
              <li>
                <Link href="/docs">Docs</Link>
              </li>
              {hasGithub ? (
                <li>
                  <a href={BRAND.github} target="_blank" rel="noreferrer">
                    Source
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
          <div>
            <h5>Network</h5>
            <ul>
              <li className="muted">
                {CHAIN.name} · chain {CHAIN.id}
              </li>
              <li>
                {purseLive() ? (
                  <a href={`${CHAIN.explorer}/address/${CONTRACTS.purse}`} target="_blank" rel="noreferrer">
                    {CONTRACT_NAME}
                  </a>
                ) : (
                  <span className="muted">{CONTRACT_NAME}: not deployed yet</span>
                )}
              </li>
              <li>
                <Link href="/token">{BRAND.symbol}</Link>
              </li>
              {BRAND.hasX ? (
                <li>
                  <a href={BRAND.x} target="_blank" rel="noreferrer">
                    X {BRAND.xHandle}
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
        <div className="ftr-bottom">
          <span>© 2026 {BRAND.name}</span>
          <span>Security reports: {BRAND.securityEmail}</span>
        </div>
      </div>
    </footer>
  );
}
