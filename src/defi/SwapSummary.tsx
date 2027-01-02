import { useQuery } from '@tanstack/react-query'
import { formatUnits } from 'viem'
import type { Offer } from './routes'
import { impactLabel, rateImpact } from './swapImpact'

export function SwapSummary({offer, ttl, reserve}: {offer: Offer; ttl: number; reserve?: bigint}) {
  const {pair, step} = offer
  const {sell, buy, amount} = pair
  const {estimate} = step
  const sample = amount / 10n
  const comparison = useQuery({
    queryKey: ['swap-impact', step.id, offer.time, sell.address, buy.address, amount.toString(), pair.account],
    enabled: ttl > 0 && sample > 0n,
    retry: false,
    staleTime: Infinity,
    gcTime: 45000,
    queryFn: async () => {
      const {quote} = await import('./routes')
      const reference = await quote({...pair, amount: sample})
      return reference.step.estimate.toAmount
    },
  })
  if (!ttl) return <div role="status">Quote expired. Refresh to check liquidity.</div>
  const impact = comparison.data
    ? rateImpact(amount, BigInt(estimate.toAmount), sample, BigInt(comparison.data))
    : undefined
  const rate = Number(formatUnits(BigInt(estimate.toAmount), buy.decimals)) / Number(formatUnits(amount, sell.decimals))
  const gas = estimate.gasCosts?.reduce((total, item) => total + Number(item.amountUSD || 0), 0)
  return (
    <div className="swap-summary">
      <div><span>Liquidity</span><strong>Full amount · {step.toolDetails.name}</strong></div>
      <div><span>Est. price impact</span>
        <strong role="status" data-high={impact !== undefined && impact >= 1}>
          {comparison.isLoading ? 'Checking…' : impactLabel(impact)}
        </strong>
      </div>
      {impact !== undefined && impact >= 1 && <small>Lower rate at this size. Try a smaller swap.</small>}
      <div><span>Minimum received</span><strong>{formatUnits(BigInt(estimate.toAmountMin), buy.decimals)} {buy.symbol}</strong></div>
      <details>
        <summary>Quote details <span>{ttl}s left</span></summary>
        <div>1 {sell.symbol} ≈ {rate.toLocaleString('en-US',{maximumSignificantDigits:7})} {buy.symbol}</div>
        <div>Slippage 0.5% · Gas {gas ? '~$'+gas.toFixed(3) : 'shown in wallet'}</div>
        {reserve !== undefined && <div>Gas reserve {formatUnits(reserve,18)} ETH</div>}
        {estimate.feeCosts?.map((fee,i)=><div key={i}>{fee.name} · {formatUnits(BigInt(fee.amount),fee.token.decimals)} {fee.token.symbol}</div>)}
        <small>Liquidity covers this quote only. Impact compares the rate with a swap one tenth the size. Routes and fees can differ.</small>
      </details>
    </div>
  )
}
