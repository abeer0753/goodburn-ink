import { asset, networks, type Pair } from './assets'
import { isCirclePair, circleQuote } from './cctp'
import type { Offer } from './routes'

export const gasSymbol=(id:number)=>networks.find(n=>n.id===id)!.nativeCurrency.symbol
export const chainLabel=(id:number)=>id===56?'BNB Chain':id===10?'Optimism':networks.find(n=>n.id===id)!.name
export function bridgeSymbols(id:number) {
  if(id===56)return ['BNB']
  if(id===5042 || id===1)return ['USDC']
  return ['USDC',gasSymbol(id)]
}

export function checkBridge(pair:Pair) {
  const other=pair.from===57073?pair.to:pair.from
  const external=pair.from===57073?pair.buy:pair.sell
  const ink=pair.from===57073?pair.sell:pair.buy
  if((pair.from!==57073 && pair.to!==57073) || other===57073 || !bridgeSymbols(other).includes(external.symbol)
    || ink.address!==asset('USDC',57073).address || external.address!==asset(external.symbol,other).address)
    throw Error('Unsupported bridge pair')
}

export type BridgeOffer=Offer | Awaited<ReturnType<typeof circleQuote>>
export async function bridgeQuote(pair:Pair, fallback:(p:Pair)=>Promise<Offer>, primary=circleQuote):Promise<BridgeOffer> {
  checkBridge(pair)
  const usdc=isCirclePair(pair)
  if(usdc) {
    try {return await primary(pair)} catch { /* Only switch providers before wallet confirmation. */ }
  }
  const offer=await fallback(pair)
  const {estimate,transactionRequest}=offer.step
  if(!transactionRequest?.data || !transactionRequest.to || (transactionRequest.chainId && Number(transactionRequest.chainId)!==pair.from))throw Error('Missing bridge transaction')
  if(usdc && BigInt(estimate.toAmountMin)*10n<pair.amount*9n)throw Error('Bridge costs exceed 10%. Try a larger amount.')
  const minimumUSD=Number(estimate.toAmountUSD)*Number(estimate.toAmountMin)/Number(estimate.toAmount)
  if(!usdc && (!Number.isFinite(minimumUSD) || !(Number(estimate.fromAmountUSD)>0) || !(minimumUSD>=Number(estimate.fromAmountUSD)*0.9)))
    throw Error('Cannot verify a fair bridge rate. Try a different amount.')
  return offer
}
