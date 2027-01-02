import assert from 'node:assert/strict'
import type { Bill } from '../src/types'
import { plan } from '../src/defi/plan'
import { amountRaw, asset, stocks } from '../src/defi/assets'
import { getAddress } from 'viem'
import { swapBalanceIssue, swapGasReserve } from '../src/defi/swapLimits'

const gasToken = { chainId: 57073, address: '0x' + '0'.repeat(40), decimals: 18 }
const reserve = swapGasReserve([
  { type: 'SUM', amount: '100', token: gasToken },
  { type: 'SEND', amount: '80', token: gasToken },
], 57073)
assert.equal(reserve, 120n)
assert.equal(swapBalanceIssue(900n, 1020n, 1020n, reserve, 0n, true), undefined)
assert.match(swapBalanceIssue(900n, 1019n, 1019n, reserve, 0n, true) ?? '', /network fees/)
assert.match(swapBalanceIssue(901n, 900n, 120n, reserve, 0n) ?? '', /token balance/)
assert.match(swapBalanceIssue(900n, 900n, 120n, undefined, 0n) ?? '', /Gas estimate/)

assert.equal(amountRaw('.1', 18), 100000000000000000n)
assert.equal(amountRaw(' 1. ', 6), 1000000n)
assert.equal(amountRaw('0.0000001', 6), 0n)
assert.equal(amountRaw((2n ** 256n).toString(), 0), 0n)

const wallet = '0x1111111111111111111111111111111111111111'
const target = '0x2222222222222222222222222222222222222222'
const bill = {
  id: 1n,
  status: 'Open',
  verificationStatus: 'verified',
  category: 'Rent',
  requester: 'alice',
  payoutAddress: 'bob',
  amount: 12n,
  funded: 4n,
  deadline: 10n,
  payoutMode: 'direct',
  requestId: 'req',
  contractAddress: target,
} as Bill
const other = { ...bill, id: 2n, amount: 9n, deadline: 12n }
const build = (items: Bill[], limit = 15n, cap = 10n, priority = false) =>
  plan(items, wallet, target, limit, cap, 'Rent', priority, 5n).map((b) => b.id)
assert.deepEqual(build([bill, other]), [2n, 1n])
assert.deepEqual(build([bill, other], 10n), [2n])
assert.deepEqual(build([bill, other], 10n, 10n, true), [1n])
assert.deepEqual(build([bill, bill], 30n), [1n])
assert.deepEqual(build([bill], 20n, 7n), [])
for (const patch of [
  { status: 'Cancelled' },
  { verificationStatus: 'rejected' },
  { isOffchain: true },
  { contractAddress: wallet },
  { requester: wallet },
  { payoutAddress: wallet },
  { payoutMode: 'external' },
  { category: 'Other' },
  { deadline: 5n },
  { funded: 12n },
  { requestId: '' },
])
  assert.deepEqual(build([{ ...bill, ...patch } as Bill]), [])
assert.equal(
  build(
    Array.from({ length: 25 }, (_, i) => ({ ...bill, id: BigInt(i + 1) })),
    500n,
  ).length,
  20,
)
assert.equal(amountRaw('0.000001', 6), 1n)
for (const x of ['-1', '0.0000001', '1e6', 'Infinity', '..2', '']) assert.equal(amountRaw(x, 6), 0n)
assert.equal(new Set(stocks.map((s) => getAddress(s.address))).size, stocks.length)
assert.throws(() => asset('NVDAx', 1))
assert.equal(asset('USDC',8453).address.toLowerCase(),'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')
assert.throws(()=>asset('USDC',56))
console.log('Funding rules, budget limits and token validation passed')

import { marketHistory } from './market'
async function testHistory() {
  const original = globalThis.fetch
  let calls = 0
  try {
    globalThis.fetch = async (url) => {
      calls++
      assert.match(String(url), /pair=NVDAxUSD&interval=60$/)
      return Response.json({
        result: {
          NVDAxUSD: [
            [123, '1', '2', '1', '2', 'ignored'],
            [123, 'bad', 2, 1, 2],
          ],
        },
      })
    }
    assert.equal((await marketHistory('NVDAx', '2D')).status, 400)
    assert.equal((await marketHistory('XYZ', '1W')).status, 400)
    assert.deepEqual((await marketHistory('NVDAx', '1W')).data, [[123, 1, 2, 1, 2]])
    assert.equal((await marketHistory('NVDAx', '1W')).status, 200)
    assert.equal(calls, 1)
    globalThis.fetch = async () => new Response(null, { status: 503 })
    assert.equal((await marketHistory('NVDAx', '1M')).status, 503)
    console.log('Market validation, history cache and outage handling passed')
  } finally {
    globalThis.fetch = original
  }
}
testHistory().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
