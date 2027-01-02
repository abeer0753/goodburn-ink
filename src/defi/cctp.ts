import { decodeFunctionData, parseEventLogs, createPublicClient, createWalletClient, custom, erc20Abi, http, pad, parseAbi, zeroHash, type Chain, type EIP1193Provider, type Hex } from 'viem'
import type { Connector } from 'wagmi'
import { asset, networks, type Pair } from './assets'

const domains:Record<number,number> = {1:0,43114:1,10:2,42161:3,8453:6,137:7,57073:21,5042:26}
const messenger = '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d'
const minter = '0xfd78EE919681417d192449715b2594ab58f5D002'
const hook = '0x636374702d666f72776172640000000000000000000000000000000000000000'
const iris = 'https://iris-api.circle.com/v2'
const abi = parseAbi([
  'function depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)',
  'function remoteTokenMessengers(uint32) view returns (bytes32)',
  'function burnLimitsPerMessage(address) view returns (uint256)',
  'function paused() view returns (bool)',
])

function rpc(id:number) {
  const chain:Chain|undefined = networks.find(n=>n.id===id)
  if(!chain) throw Error('Unsupported network')
  return createPublicClient({chain,transport:http(id===57073?'https://rpc-gel.inkonchain.com':undefined,{timeout:7000,retryCount:1})})
}

export function isCirclePair(p:Pair) {
  const nativeUSDC = (id:number, token:Pair['sell']) => domains[id]!==undefined &&
    token.decimals===6 && token.address.toLowerCase()===asset('USDC',id).address.toLowerCase()
  return p.from!==p.to && (p.from===57073 || p.to===57073) &&
    nativeUSDC(p.from,p.sell) && nativeUSDC(p.to,p.buy)
}

// Standard finality avoids relying on Circle's shared fast-transfer allowance.
export function forwardingFee(rows:{finalityThreshold:number;minimumFee:number;forwardFee?:{high:number}}[], amount:bigint) {
  const standard=rows.find(r=>r.finalityThreshold===2000)
  const high=standard?.forwardFee?.high
  if(!standard || !Number.isSafeInteger(high) || !high || high<0 ||
    !Number.isFinite(standard.minimumFee) || standard.minimumFee<0) throw Error('No standard fee')
  const fee=BigInt(high)+(amount*BigInt(Math.ceil(standard.minimumFee*100))+999999n)/1000000n
  if(fee>=amount || fee*10n>amount) throw Error('Forwarding too expensive')
  return fee
}

async function feeFor(p:Pair) {
  const response=await fetch(iris+'/burn/USDC/fees/'+domains[p.from]+'/'+domains[p.to]+'?forward=true',
    {signal:AbortSignal.timeout(6500),cache:'no-store'})
  if(!response.ok) throw Error('Forwarding unavailable')
  return forwardingFee(await response.json(),p.amount)
}

export async function circleQuote(pair:Pair) {
  if(!isCirclePair(pair) || pair.amount<=0n) throw Error('Invalid USDC pair')
  const client=rpc(pair.from)
  const [fee,limit,remote,paused,gasPrice]=await Promise.all([
    feeFor(pair),
    client.readContract({abi,address:minter,functionName:'burnLimitsPerMessage',args:[pair.sell.address]}),
    client.readContract({abi,address:messenger,functionName:'remoteTokenMessengers',args:[domains[pair.to]]}),
    client.readContract({abi,address:minter,functionName:'paused'}),
    client.getGasPrice(),
  ])
  if(paused || limit<pair.amount || remote.toLowerCase()!==pad(messenger).toLowerCase() || !gasPrice)
    throw Error('CCTP not available')
  // Preliminary allowance + burn budget. Simulate and price each actual call before signing.
  const reserve=gasPrice*650000n
  const minimum=(pair.amount-fee).toString()
  return {circle:true as const, pair, fee, reserve, time:Date.now(),
    step:{estimate:{toAmount:minimum,toAmountMin:minimum}}}
}
type CircleOffer=Awaited<ReturnType<typeof circleQuote>>
let pendingSignature = false
export async function sendCircle(offer:CircleOffer,connector:Connector,notice:(s:string)=>void) {
  if (pendingSignature) throw Error('A Circle transfer is already in progress.')
  pendingSignature=true
  try { return await submitCircle(offer,connector,notice) }
  finally { pendingSignature=false }
}

async function submitCircle(offer:CircleOffer,connector:Connector,notice:(s:string)=>void) {
  const p=offer.pair
  if(!isCirclePair(p)||!p.amount||offer.fee<=0n||offer.fee>=p.amount) throw Error('Invalid CCTP request')
  const client=rpc(p.from)
  const account=p.account
  const provider=await connector.getProvider() as EIP1193Provider
  const wallet=createWalletClient({account,chain:client.chain,transport:custom(provider)})
  if(await wallet.getChainId()!==p.from) await connector.switchChain?.({chainId:p.from})
  async function check() {
    const accounts=await provider.request({method:'eth_accounts'})
    if(accounts[0]?.toLowerCase()!==account.toLowerCase() || await wallet.getChainId()!==p.from)
      throw Error('Check wallet and network.')
    if(Date.now()-offer.time>=45000)throw Error('Quote expired. Refresh before signing.')
  }
  await check()
  const token={abi:erc20Abi,address:p.sell.address} as const
  const allowance=await client.readContract({...token,functionName:'allowance',args:[account,messenger]})
  if(allowance<p.amount) {
    const approval={...token,account,functionName:'approve',args:[messenger,p.amount]} as const
    const {result}=await client.simulateContract(approval)
    if(!result) throw Error('USDC approval unavailable.')
    await check()
    notice('Approve the exact USDC amount in your wallet.')
    const hash=await wallet.writeContract(approval)
    notice('Waiting for USDC approval…')
    const receipt=await client.waitForTransactionReceipt({hash,timeout:120000})
    if(receipt.status!=='success') throw Error('Approval reverted.')
  }
  const burn={address:messenger,abi,account,functionName:'depositForBurnWithHook',
    args:[p.amount,domains[p.to],pad(account),p.sell.address,zeroHash,offer.fee,2000,hook]} as const
  const [fee,gas,price,balance]=await Promise.all([feeFor(p),client.estimateContractGas(burn),
    client.getGasPrice(),client.getBalance({address:account})])
  if(fee>offer.fee) throw Error('Forwarding fee changed. Refresh your quote.')
  if(balance<gas*price*125n/100n+(p.from===5042?p.amount*10n**12n:0n))throw Error('Keep more funds for source gas.')
  await client.simulateContract(burn)
  await check()
  notice('Confirm the USDC burn in your wallet. Circle forwards the mint.')
  return wallet.writeContract(burn)
}

export function matchesDelivery(logs: import("viem").Log[],to:number,recipient:string,amount:bigint,maxFee:bigint) {
  if(maxFee<0n || maxFee>=amount)return false
  return parseEventLogs({abi:erc20Abi,eventName:'Transfer',logs}).some(log=>
      !log.removed && log.address.toLowerCase()===asset('USDC',to).address.toLowerCase() &&
      log.args.to.toLowerCase()===recipient && log.args.value>=amount-maxFee && log.args.value<=amount)
}

export async function circleStatus(hash:Hex,from:number,to:number,signal:AbortSignal,recipient:string) {
  const receipt=await rpc(from).getTransactionReceipt({hash}).catch(()=>null)
  if(!receipt)return {done:false,label:'Waiting for the source transaction…'}
  if(receipt.status==='reverted')return {done:true,label:'Burn reverted. No USDC was bridged.'}
  const r=await fetch(iris+'/messages/'+domains[from]+'?transactionHash='+hash,{signal,cache:'no-store'})
  if(!r.ok&&r.status!==404)throw Error('Circle status unavailable')
  const m=r.ok?(await r.json()).messages?.[0]:undefined
  if(!m || m.status!=='complete')return {done:false,label:'USDC burned · Waiting for Circle attestation.'}
  if(m.forwardState==='FAILED' && /^0x[0-9a-f]{64}$/i.test(m.eventNonce)) {
    const used=await rpc(to).readContract({
      address:'0x81D40F21F12A8F0E3252Bccb954D722d4c464B64',
      abi:parseAbi(['function usedNonces(bytes32) view returns (uint256)']),
      functionName:'usedNonces',args:[m.eventNonce],
    })
    if(used===1n)return {done:true,label:'Message processed. Check your destination wallet to confirm the amount.'}
  }
  if(m.forwardState==='FAILED')return {done:false,label:'Forwarding failed. Recover the mint through Circle using the source hash. Do not resend.'}
  if(m.forwardState==='COMPLETE' && /^0x[0-9a-f]{64}$/i.test(m.forwardTxHash)){
    const mint=await rpc(to).getTransactionReceipt({hash:m.forwardTxHash})
    const tx=await rpc(from).getTransaction({hash})
    if(tx.to?.toLowerCase()!==messenger.toLowerCase() || tx.from.toLowerCase()!==recipient)
      throw Error('Unexpected burn account')
    const burn=decodeFunctionData({abi,data:tx.input})
    if(burn.functionName!=='depositForBurnWithHook')throw Error('Unexpected burn method')
    const [amount,domain,target,token,,maxFee]=burn.args
    if(domain!==domains[to] || target.toLowerCase()!==pad(recipient as Hex) ||
      token.toLowerCase()!==asset('USDC',from).address.toLowerCase() || maxFee>=amount)
      throw Error('Unexpected burn parameters')
    const delivered=matchesDelivery(mint.logs,to,recipient,amount,maxFee)
    if(mint.status==='success' && mint.transactionHash.toLowerCase()===m.forwardTxHash.toLowerCase() && delivered)
      return {done:true,label:'USDC delivered by Circle.'}
    return {done:false,label:'Delivery unconfirmed. Check your destination wallet. Do not resend.'}
  }
  return {done:false,label:'Attested · Waiting for the destination mint.'}
}
