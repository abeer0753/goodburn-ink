import { zeroAddress } from 'viem'

type GasCost = { type: string; amount: string; token: { chainId: number; address: string; decimals: number } }

export function swapGasReserve(costs: readonly GasCost[] | undefined, chainId: number): bigint | undefined {
  const nativeCosts = costs?.filter(({ token }) =>
    token.chainId === chainId && token.address.toLowerCase() === zeroAddress && token.decimals === 18,
  )
  if (!nativeCosts?.length) return undefined
  const totals = nativeCosts.filter(cost => cost.type === 'SUM')
  const items = totals.length ? totals : nativeCosts
  if (items.some(cost => !/^\d+$/.test(cost.amount))) return undefined
  const estimate = items.reduce((sum, cost) => sum + BigInt(cost.amount), 0n)
  return estimate > 0n ? (estimate * 120n + 99n) / 100n : undefined
}

export function swapBalanceIssue(
  amount: bigint,
  spendBalance: bigint | undefined,
  ethBalance: bigint | undefined,
  gasReserve: bigint | undefined,
  transactionValue: bigint,
  nativeInput = false,
): string | undefined {
  if (spendBalance === undefined || ethBalance === undefined) return 'Could not verify wallet balances.'
  if (amount > spendBalance) return 'Amount exceeds your token balance.'
  if (gasReserve === undefined) return 'Gas estimate unavailable. Refresh the quote.'
  const ethSpend = nativeInput && amount > transactionValue ? amount : transactionValue
  if (ethBalance < ethSpend + gasReserve) return 'Not enough ETH left for the quoted network fees.'
}
