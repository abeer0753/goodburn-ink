import { checkBridge } from './bridge'
import { acceptableReturn, assertAvailable } from './stockTrading'
import { createConfig, EVM, getQuote, getStatus, convertQuoteToRoute, executeRoute, type RouteExtended } from '@lifi/sdk'
import { createWalletClient, custom, type EIP1193Provider } from 'viem'
import type { Connector } from 'wagmi'
import { networks, type Pair } from './assets'

createConfig({
  integrator: 'GoodBurnInk',
  providers: [EVM()],
  preloadChains: false,
  disableVersionCheck: true,
})
export async function quote(p: Pair) {
  if(p.from!==p.to) checkBridge(p)
  else assertAvailable(p)
  const step = await getQuote({
    fromChain: p.from,
    toChain: p.to,
    fromToken: p.sell.address,
    toToken: p.buy.address,
    fromAddress: p.account,
    toAddress: p.account,
    fromAmount: p.amount.toString(),
    slippage: 0.005,
  })
  const a = step.action
  const same = (x?: string, y?: string) => !!x && x.toLowerCase() === y?.toLowerCase()
  if (
    a.fromChainId !== p.from ||
    a.toChainId !== p.to ||
    !same(a.fromToken.address, p.sell.address) ||
    !same(a.toToken.address, p.buy.address) ||
    a.fromToken.decimals !== p.sell.decimals ||
    a.toToken.decimals !== p.buy.decimals ||
    !same(a.fromAddress, p.account) ||
    !same(a.toAddress, p.account) ||
    BigInt(a.fromAmount) !== p.amount ||
    BigInt(step.estimate.toAmountMin) <= 0n
  )
    throw Error('Route details do not match your order.')
  return { step, time: Date.now(), pair: p }
}
export type Offer = Awaited<ReturnType<typeof quote>>

export function quoteFailure(error: unknown, pair: Pair) {
  const failure = error as {status?: number; cause?: {status?: number}} | null
  const status = failure?.status ?? failure?.cause?.status
  if (status === 429) return 'Quote requests are rate limited. Wait a moment before retrying.'
  if (status === 404) return `No route for ${pair.sell.symbol} → ${pair.buy.symbol} at this amount. Try another amount or token.`
  return 'Could not verify a quote. Check your connection and try again.'
}

export async function quoteStock(pair: Pair) {
  const primary = await quote(pair)
  const exit = {
    ...pair,
    sell: pair.buy,
    buy: pair.sell,
    amount: BigInt(primary.step.estimate.toAmountMin),
  }
  try {
    const reverse = await quote(exit)
    if (!acceptableReturn(pair.amount, BigInt(reverse.step.estimate.toAmountMin))) {
      throw Error("Trading paused. Round-trip loss exceeds 10% before gas.")
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Trading paused.')) throw error
    throw new Error('Trading paused. Reverse quote unavailable. ' + quoteFailure(error, exit))
  }
  return primary
}
let active = false
export async function runRoute(offer: Offer, connector: Connector, progress: (route: RouteExtended) => void) {
  if(offer.pair.from!==offer.pair.to) checkBridge(offer.pair)
  else assertAvailable(offer.pair)
  if (active) throw Error('Another transfer is in progress.')
  if (offer.pair.account === '0x0000000000000000000000000000000000000001')
    throw Error('Connect a wallet and refresh your quote.')
  active = true
  try {
    const { pair: p } = offer
    const provider = (await connector.getProvider()) as EIP1193Provider
    const wallet = async (id: number) => {
      const chain = networks.find((n) => n.id === id)
      if (!chain || id !== p.from) throw Error('Unexpected source network.')
      const client = createWalletClient({ account: p.account, chain, transport: custom(provider) })
      if ((await client.getChainId()) !== id) await client.switchChain({ id })
      const accounts = await provider.request({ method: 'eth_accounts' })
      if (accounts[0]?.toLowerCase() !== p.account.toLowerCase() || (await client.getChainId()) !== id)
        throw Error('Wallet changed. Request a fresh quote.')
      return client
    }
    const client = await wallet(p.from)
    if (Date.now() - offer.time > 45000) throw Error('Quote expired. Request a fresh quote.')
    createConfig({
      integrator: 'GoodBurnInk',
      preloadChains: true,
      disableVersionCheck: true,
      providers: [EVM({ getWalletClient: async () => client, switchChain: wallet })],
    })
    const result = await executeRoute(convertQuoteToRoute(offer.step), {
      disableMessageSigning: true,
      infiniteApproval: false,
      updateRouteHook: progress,
      acceptExchangeRateUpdateHook: async () => false,
    })
    if (!result.steps.every((step) => step.execution?.status === 'DONE'))
      throw Error('Check your wallet for the transfer status.')
    if (p.from !== p.to && result.steps.some(step => step.execution?.process.some(
      process => process.type === 'RECEIVING_CHAIN' &&
        (process.substatus === 'PARTIAL' || process.substatus === 'REFUNDED'),
    ))) throw Error('Bridge did not deliver the full quoted amount.')
    if (p.to === 57073 && p.from !== p.to) await client.switchChain({ id: p.to }).catch(() => {})
  } finally {
    active = false
  }
}

export async function bridgeStatus(txHash:string,fromChain:number,toChain:number,bridge:string,signal:AbortSignal){
  const result=await getStatus({txHash,fromChain,toChain,bridge},{signal})
  if(result.status==='DONE'){
    const substatus='substatus' in result?result.substatus:undefined
    return {done:true,label:substatus==='REFUNDED'?'Bridge refunded':substatus==='PARTIAL'?'Bridge partially completed. Check received funds.':'Bridge delivered'}
  }
  if(result.status==='FAILED')return {done:true,label:'Bridge failed. Check source transaction and funds.'}
  return {done:false,label:'Bridge pending. Waiting for destination confirmation.'}
}
