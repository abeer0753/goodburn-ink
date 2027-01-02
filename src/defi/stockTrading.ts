import type { Pair } from './assets'

// Minimum USDC returned (6 decimals) in the 10 USDC Ink probe, before gas.
// null means no two-way route. Recheck with scripts/check-xstocks.mjs before enabling.
const probe = new Map<string, bigint | null>([
  ['NVDAx', 9751433n], ['TSLAx', 9843545n], ['AAPLx', 9836269n], ['QQQx', 9783389n],
  ['MSFTx', 3485784n], ['AMZNx', 909027n], ['GOOGLx', 189647n], ['METAx', 4797180n],
  ['COINx', 74n], ['MSTRx', null], ['NFLXx', 9837741n], ['PLTRx', 9838014n],
  ['GLDx', null], ['AMDx', 26n], ['TSMx', null], ['HOODx', 1134533n],
])

export function acceptableReturn(input: bigint, minimum: bigint) {
  return input > 0n && minimum * 100n >= input * 90n
}

export function stockPause(symbol: string) {
  const minimum = probe.get(symbol)
  if (minimum == null) return 'Two-way liquidity not verified.'
  if (!acceptableReturn(10000000n, minimum)) return 'Excessive round-trip loss in liquidity check.'
}

export function assertAvailable(pair: Pair) {
  for (const token of [pair.sell, pair.buy]) {
    if (token.symbol === 'USDC' || token.symbol === 'ETH') continue
    const reason = stockPause(token.symbol)
    if (reason) throw Error('Trading paused. ' + reason)
  }
}
