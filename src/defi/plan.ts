import type { Bill } from '../types'
import { isDonorEligible } from '../donorEligibility'

export function plan(
  bills: Bill[],
  wallet: string,
  contract: string,
  budget: bigint,
  cap: bigint,
  category: string,
  urgent: boolean,
  now = BigInt(Math.floor(Date.now() / 1000)),
) {
  const picked: Bill[] = []
  if (!contract || !wallet || budget <= 0n || cap <= 0n) return picked
  const sorted = bills.filter(
    (b) =>
      isDonorEligible(b) &&
      b.id > 0n &&
      b.deadline > now &&
      b.amount > b.funded &&
      b.payoutMode !== 'external' &&
      (!b.contractAddress || b.contractAddress.toLowerCase() === contract.toLowerCase()) &&
      ![b.requester, b.payoutAddress].some((a) => a.toLowerCase() === wallet.toLowerCase()) &&
      (category === 'All' || b.category === category),
  )
  sorted.sort((a, b) =>
    urgent ? Number(a.deadline - b.deadline) : Number(a.amount - a.funded - (b.amount - b.funded)),
  )
  for (const b of sorted) {
    const left = b.amount - b.funded
    if (left > budget || left > cap || picked.some((p) => p.id === b.id)) continue
    budget -= left
    picked.push(b)
    if (picked.length === 20) break
  }
  return picked
}
