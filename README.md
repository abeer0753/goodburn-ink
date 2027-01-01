# GoodBurn on Ink

Open **Docs** in the running app at `/docs`. The [guides](src/guides.ts) and [interface reference](src/Docs.tsx) use the Ink app configuration and frontend ABI. Historical Base migration notes, Arc instructions and the old whitepaper describe earlier designs. Use the Ink configuration and deployed contract for current integrations.

GoodBurn lets a requester submit a bill for review. A donor can pay the remaining balance or contribute part of it in native USDC. A wallet transfer alone cannot confirm that the original vendor was paid.

## Local preview

Ink Mainnet (57073) uses [GoodBurn](https://explorer.inkonchain.com/address/0xb3A0bC75AaF3796b6b318db5944348efc99eB465) from block 65192609. Set `VITE_GOODBURN_INK_MAINNET_ADDRESS=0xb3A0bC75AaF3796b6b318db5944348efc99eB465` in `.env` for local development and in the frontend build environment. The owner and manual treasury at deployment were `0xc270303EA3bF1D6fE8ff62AA8D84e922B22Fa0Dc`. Both fees were zero after block 65192633.

Use Node 22.12 or later. Run `npm ci`, then `npm run server` and `npm run dev` in separate terminals. Open the URL printed by Vite. Without an Ink deployment the UI is a preview. Never set a previous network's contract address.

## Deployment checklist

1. Test the core contract on Ink Sepolia (763373) with your own six-decimal mock ERC-20. Set `INK_SEPOLIA_TEST_USDC` for the Foundry scripts. The wallet UI targets mainnet only.
2. Check the owner, payout destinations, fees and manual treasury before deploying. The suite script sets a 10% manual fee. Use the core contract for direct payments. Do not enable manual settlement until the treasury is confirmed.
3. For Ink Mainnet (57073), use [Circle native USDC](https://developers.circle.com/stablecoins/usdc-contract-addresses) at `0x2D270e6886d130D724215A266106e6832161EAEd`. Gas is ETH. Verify chain, token, owner and contract source on [Ink Explorer](https://explorer.inkonchain.com). Test a small payment, partial payment and cancellation with separate wallets.
4. Set `VITE_GOODBURN_INK_MAINNET_ADDRESS` in .env for Vite and Express. Restart both. Set the same public address in `GOODBURN_INK_MAINNET_ADDRESS` for the Worker. Rebuild before publishing. Keep private keys out of the app and chat.
5. Run `npm run typecheck`, `npm run server:test`, `forge test` and `npm run build`. Keep sensitive evidence and contact details out of public metadata.

## Pilot

Start with one community and a small group of reviewed requests. Track distinct donors, funded bills, repeat donors and time to first contribution. Publish only consented, anonymized outcomes. Once live, use the [Ink Builder Program](https://docs.inkonchain.com/ink-builder-program/overview) ecosystem listing application.
