# NEV4

NEV4 is for people who run agents on paid jobs. A job pays a reward, but the agent spends on data and compute to finish
it, and those costs can quietly eat the whole reward. NEV4 turns the margin you need into a hard spending cap per job: the
cap is the reward minus the margin you keep, a contract on Elysium holds the budget, the agent's own key pays the providers
you allowed straight from it, and any purchase past the cap is held on chain instead of paid. When the job closes you see the
reward received, every cost and the net.

Job budgets for agents on Elysium. Set a spending cap and see what each task earns after costs.

## Read this before anything else

This repository (https://github.com/nev4-xyz/nev4) is the working code behind https://nev4.xyz.

- **What runs today.** The site, the `NevfourJobPurse` contract, the agent example in `examples/agent.mjs` and the scripts
  that check a deployment. Opening a job, funding it, spending through the agent key, holding spends past a limit, paying
  the reward, withdrawing and closing are all real transactions; nothing on the site is a mock-up of them.
- **What reads live data.** Every job, ledger line and report is read from Elysium (chain 99901) through its public RPC. The
  accept check runs the deployed contract's own `quote()` on Elysium.
- **Deployment status.** `NevfourJobPurse` is deployed on Elysium at `0x239849b9e807af9ee79ea36d0a77ebcd8346c56d`
  (3 Dec 2026, block 16218399), with its source verified on the Elysium explorer and on Sourcify. `verify-deployment`
  reports MATCH against this repository's build.
- **Planned, not built.** Paying for job credits with $NEV4 is a concept. The purse has no $NEV4 code path today.
- **What nothing here claims.** No promise that a job will be profitable, that an estimate is right, or that $NEV4 has any
  value. The contract limits what the agent key can spend; it does not judge whether a provider delivered.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/check`, `/jobs`, `/jobs/new`, `/jobs/[id]`, `/sdk`, `/docs`, `/token`) and API routes (`/api/quote`, `/api/jobs`, `/api/job/[id]`, `/api/proof`, `/api/health`, `/api/chain`, `/api/rpc`). |
| `src/components/` | Interface components: wallet dialog, job forms and reports, the accept check, transaction status. |
| `src/config/` | `brand.ts` (name, ticker, token address, links, chain) and `contracts.ts` (deployed contract address). Every brand value is read from here. |
| `src/lib/` | Chain reads, the RPC relay with its limits, fee building, rate limiting, the cap arithmetic and the tests that cover them. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`): unit, hostile, fuzz, invariants and Elysium fork tests. |
| `examples/` | `agent.mjs`: an agent paying from a job with viem, outside any browser. |
| `scripts/` | `verify-deployment` and the contract artifact builder. |
| `public/` | Static images, icons and wallet logos. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
forge test --match-contract Fork --fork-url https://rpc.elysium.kinetiq.xyz
```

### What was checked for this snapshot

3 Dec 2026 (UTC), Node.js 25.8.2, forge 1.5.1:

- `npm run typecheck`: exit 0. `npm test`: 48 pass, 0 fail.
- `npm run build`: 24 routes (pages, API routes and generated images).
- `forge test`: 45 passed (42 unit, hostile and fuzz tests at 1024 runs; 3 invariants). Fork tests against Elysium: 3 passed
  (native HYPE job, a USDC job on the chain's real USDC, deploy gas about 1.75 M in the EVM).
- Browser tests on a local fork of Elysium (anvil, chain id 99901; 14 steps, 14 passed): open a HYPE job from the form, fund,
  four spends through the agent key (two paid, two held), reward paid by a third address, withdraw, close, report and ledger;
  a USDC job on the chain's real USDC contract (short balance refused, approve exactly 5 USDC, then open; the purse holds
  5 USDC; list, job page and canAccept in USDC); wallet dialog, layout at 360 to 1440 px; plus hostile calls from the command line, the Node agent example and `verify-deployment` (MATCH on
  the real deployment, MISMATCH on a wrong address). Deployment gas on that chain: 1,900,033.
- On Elysium itself (chain 99901): `verify-deployment` on `0x239849b9e807af9ee79ea36d0a77ebcd8346c56d` with its creation
  transaction printed MATCH (runtime byte for byte, creation input equal to this build, `quote(100, 30, 50)` = cap 70,
  `jobCount()` = 0). Source verified on the Elysium explorer and on Sourcify (runtime and creation match).
- Not run: jobs on Elysium itself. At this snapshot no job has been opened on the deployed contract yet.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4970. With no configuration everything that reads the chain works against the public Elysium RPC. The
wallet dialog shows WalletConnect as "Not configured on this site yet" until `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex
characters) is set; rate-limit counters stay in memory unless `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set.

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| `NevfourJobPurse` (with the internal library `NevfourCapMath`) | `0x239849b9e807af9ee79ea36d0a77ebcd8346c56d` | https://elysium.kinetiq.xyz/address/0x239849b9e807af9ee79ea36d0a77ebcd8346c56d |

Created 3 Dec 2026 in Elysium block 16218399, transaction
`0xa8108738100976e3ce2e1a6754a9b0308534de9cfbdfa82c0766f4f8227b0e29`. No constructor arguments. Source verified on the
explorer and on Sourcify (https://repo.sourcify.dev/99901/0x239849b9e807af9ee79ea36d0a77ebcd8346c56d).

One contract holds every job. A job records its operator, agent key, asset (HYPE or an ERC-20), reward, minimum margin,
cap, optional per-spend limit, deadline, escrow, what was spent by kind (data, compute, other), held attempts and the
outcome. Only the operator can fund (never above the cap), withdraw unspent funds (at any time), change the agent key or
the provider list, lower the cap and close the job. Only the agent key can spend, only to allowed providers. Anyone can pay
the reward, which is forwarded to the operator in the same transaction. There is no owner, admin, pause, fee or upgrade
path. The contract holds exactly the sum of every job's unspent escrow; the invariant tests check that.

## Verify a deployment

```
npm run verify-deployment -- --index <purse address> --index-tx <creation tx>
```

The script compares the bytecode on Elysium with the build in this repository, calls `quote()` and `jobCount()`, checks the
creation transaction, and prints MATCH or the first difference. `VERIFY_RPC_URL` points it at another RPC.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Elysium |
| Chain ID | 99901 |
| Currency | HYPE |
| RPC | https://rpc.elysium.kinetiq.xyz |
| Explorer | https://elysium.kinetiq.xyz |

The site offers to add it when you connect.

## Data sources and limits

- Elysium public RPC (`https://rpc.elysium.kinetiq.xyz`) for every read, through the site's relay at `/api/rpc`, which only
  forwards read methods and calls to the NEV4 contract, with size and rate limits.
- Job lists and job ledgers are cached for a few seconds on the server; a ledger is one `eth_getLogs` call filtered on the
  job id.
- When the RPC does not answer, pages say the chain could not be read and keep the last good answer; nothing is invented.
- Nothing is priced in USD: there is no price feed on Elysium that this site uses.
- A job description stays in the browser that opened it; only its keccak256 hash is on chain.

## Token

$NEV4 is the NEV4 token on Elysium. Contract address: `0xb53745F30F737E42a2d698e3148b9DCCeDa7d7C7` (also on https://nev4.xyz/token). It has no promised
value. Paying for job credits in $NEV4 is planned, not built.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`).
2. Optional environment variables:

| Variable | What it is for | Format |
|---|---|---|
| `ELYSIUM_RPC_URL` | server-side reads through another RPC | `https://…` |
| `NEXT_PUBLIC_ELYSIUM_RPC_URL` | browser reads through another RPC | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | shared rate-limit counters | REST URL and its token |
| `STORE_KEY_PREFIX` | key prefix in that store | short text, default `nevfour:` |

3. Contract: the site reads the `NevfourJobPurse` listed above. To run your own, deploy it with no constructor arguments
   (`cd contracts && forge create src/NevfourJobPurse.sol:NevfourJobPurse --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast`
   with your own key), put the address, the receipt's Elysium block and the transaction into `src/config/contracts.ts`,
   and run `npm run verify-deployment`.
4. After the deploy: `/` answers 200, `/api/health` shows `ok: true` with chain id 99901, `/api/proof` shows the contract.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The contract, the API routes and transaction building are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The Geist, Geist Mono and Geist Pixel fonts in `src/fonts/` are
under the SIL Open Font License (`src/fonts/OFL-geist.txt`, `src/fonts/OFL-geist-mono.txt`). Wallet logos in `public/wallets/` belong to their projects and are used
only to identify each wallet. The NEV4 name, logo and artwork belong to the project and are not licensed for reuse as a brand.
