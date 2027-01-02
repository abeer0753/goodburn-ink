import assert from 'node:assert/strict'
import { acceptableReturn, assertAvailable, stockPause } from '../src/defi/stockTrading'
import { stocks, usdc, type Pair } from '../src/defi/assets'

const active = ['NVDAx','TSLAx','AAPLx','QQQx','NFLXx','PLTRx']
assert.equal(stocks.length, 16)
assert.equal(acceptableReturn(100n,90n),true)
assert.equal(acceptableReturn(100n,89n),false)
assert.equal(acceptableReturn(0n,0n),false)
assert.ok(stockPause('unknown'))
for (const stock of stocks) {
  for (const [sell,buy] of [[stock,usdc],[usdc,stock]]) {
    const pair: Pair = { from:57073, to:57073, sell, buy, amount:1n, account:'0x0000000000000000000000000000000000000001' }
    if (active.includes(stock.symbol)) assert.doesNotThrow(()=>assertAvailable(pair))
    else assert.throws(()=>assertAvailable(pair), /Trading paused/)
  }
}
console.log('16 xStocks, both directions and loss boundaries passed')
