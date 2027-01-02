import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const stocks = JSON.parse(readFileSync(new URL('../src/defi/stocks.json', import.meta.url)))
const cash = { address: '0x2D270e6886d130D724215A266106e6832161EAEd', decimals: 6 }
const account = '0x0000000000000000000000000000000000000001'
const same = (a,b) => a?.toLowerCase() === b.toLowerCase()
async function quote(from, to, amount) {
  const params = new URLSearchParams({
    fromChain: '57073', toChain: '57073', fromToken: from.address, toToken: to.address,
    fromAmount: amount, fromAddress: account, toAddress: account, slippage: '0.005', integrator: 'GoodBurnInk',
  })
  const response = await fetch('https://li.quest/v1/quote?' + params, {signal: AbortSignal.timeout(15000)})
  if (!response.ok) return { error: response.status, message: (await response.text()).slice(0,100) }
  const {action:a,estimate:e,tool,transactionRequest:tx} = await response.json()
  if (a.fromChainId !== 57073 || a.toChainId !== 57073 || !same(a.fromToken.address,from.address)
    || !same(a.toToken.address,to.address) || a.fromToken.decimals !== from.decimals || a.toToken.decimals !== to.decimals
    || !same(a.fromAddress,account) || !same(a.toAddress,account) || a.fromAmount !== amount
    || !(BigInt(e.toAmountMin)>0n) || !tx?.to || !tx.data) throw Error('Invalid quote')
  return {tool, min:e.toAmountMin}
}
for (const stock of stocks) {
  const result = {symbol:stock.symbol, at:new Date().toISOString()}
  try {
    const response = await fetch('https://api.xstocks.fi/api/v2/public/assets/'+stock.symbol,{signal:AbortSignal.timeout(15000)})
    if (!response.ok) throw Error('Registry HTTP '+response.status)
    const asset = await response.json()
    const ink = asset.deployments.find(d=>d.network==='Ink' && d.chainId===57073)
    result.address = ink?.address
    result.verified = asset.symbol===stock.symbol && same(ink?.address,stock.address)
    result.halted = asset.isTradingHalted
    if (!result.verified || result.halted) throw Error('Check registry')
    result.buy = await quote(cash,stock,'10000000')
    result.sell = await quote(stock,cash,result.buy.min ?? '100000000000000000')
  } catch(e) {result.error=e.message}
  console.log(JSON.stringify(result))
  if(result.error || !result.buy?.min || !result.sell?.min) process.exitCode=1
  await sleep(300)
}
