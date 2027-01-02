# GoodBurn on Ink — internal release checks

P0 remains open. This record covers local engineering checks. It does not constitute an independent audit.

## Deployment evidence

Ink mainnet (57073), block 65358721. The runtime for
`0xb3A0bC75AaF3796b6b318db5944348efc99eB465` matches the build from
`7595ff6` with the native USDC immutable populated. Runtime Keccak-256 is
`0x93d5d7a954f4b9a1b7f7fb3bfc2787b9d0c561c6cf925a66ad59aa44eee35099`.
Use Solidity 0.8.28+commit.7893614a, via IR, Cancun, optimizer 200 runs,
IPFS metadata and the launch remappings for explorer verification.

The current source adds two checks in `markManualFulfilled`. The deployed
owner can still record a proof before full funding or replace an existing
proof. Admin API checks cannot constrain direct owner transactions.
Require a migration decision before relying on these guarantees. Preserve
existing bill IDs scoped to the original contract and outstanding balances
if migrating.

## Reproduce

Run from the project root with dependencies installed. Keep outputs separate
from the tracked launch artifact.

```powershell
forge test --offline --out scratch/security-out --cache-path scratch/security-cache
forge test --match-contract InkForkTest --fork-url ink --fork-block-number 65358721 --offline --out scratch/security-out --cache-path scratch/security-cache -vv
node node_modules/jiti/bin/jiti.js server/paymentWorker.test.ts
node node_modules/jiti/bin/jiti.js server/admin-ink.test.ts
node node_modules/jiti/bin/jiti.js server/bridge.test.ts
npm run typecheck
```

The fork tests use local balances and verify a partial contribution and
final payment. The deployed instance also passed owner, treasury, fee,
pause, USDC and runtime checks. Historical replay requires an archive RPC.

## Remaining evidence

- Confirm a public explorer source match for the launch build.
- Obtain independent review covering the deployed revision and proposed changes.
- Verify production admin access and wallet authorization after rollout.
- Record a signed live bill settlement and CCTP burn and mint receipts with
  explicit transaction approval. The bridge checks use synthetic logs and
  rely on Circle for the association between source and destination hashes.
- xStocks eligibility was excluded from this review.
