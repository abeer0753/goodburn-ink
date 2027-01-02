import assert from 'node:assert/strict'
import { asset, networks, type Pair } from '../src/defi/assets'
import { bridgeSymbols, bridgeQuote, checkBridge } from '../src/defi/bridge'
import { erc20Abi, encodeEventTopics, toHex, zeroAddress, type Log } from "viem"
import { matchesDelivery, forwardingFee, isCirclePair, circleQuote } from '../src/defi/cctp'
import { swapBalanceIssue } from '../src/defi/swapLimits'
import type { Offer } from '../src/defi/routes'

const account='0x0000000000000000000000000000000000000001'
function pair(id:number, symbol:string, reverse=false):Pair {
  const external=asset(symbol,id), ink=asset('USDC',57073)
  return {from:reverse?57073:id,to:reverse?id:57073,sell:reverse?ink:external,
    buy:reverse?external:ink,amount:10000000n,account}
}
const transfer={
  address:asset('USDC',57073).address,
  topics:encodeEventTopics({abi:erc20Abi,eventName:'Transfer',args:{from:zeroAddress,to:account}}),
  data:toHex(990n,{size:32}),removed:false,
} as Log
const delivered=(log:Log)=>matchesDelivery([log],57073,account,1000n,10n)
assert.ok(delivered(transfer))
assert.equal(delivered({...transfer,removed:true}),false)
assert.equal(delivered({...transfer,address:zeroAddress}),false)
assert.equal(delivered({...transfer,data:toHex(989n,{size:32})}),false)
assert.equal(matchesDelivery([transfer],57073,zeroAddress,1000n,10n),false)
const fee=[{finalityThreshold:2000,minimumFee:0,forwardFee:{high:51000}}]
assert.equal(forwardingFee(fee,10000000n),51000n)
assert.throws(()=>forwardingFee(fee,100000n))
assert.throws(()=>forwardingFee([],10000000n))
assert.equal(swapBalanceIssue(10000000n,10000000n,10000000000000000000n,1000n,10000000000000000000n)!==undefined,true)
assert.equal(networks.length,9)
for(const chain of networks.slice(1)) {
  for(const symbol of bridgeSymbols(chain.id)){
    for(const reverse of [true,false]){
      const p=pair(chain.id,symbol,reverse)
      checkBridge(p)
      assert.equal(isCirclePair(p),symbol==='USDC')
    }
  }
}
const testPair=pair(5042,'USDC')
assert.throws(()=>checkBridge({...testPair,to:137}))
assert.throws(()=>checkBridge({...testPair,buy:asset('USDC',1)}))
assert.throws(()=>asset('USDC',56))
assert.throws(()=>asset('ETH',137))
async function test() {
  let calls=0
  const fallback=async(p:Pair)=>{
    calls++
    return {pair:p,step:{transactionRequest:{to:account,data:'0xab'},estimate:{
      toAmountMin:'9900000',toAmount:'10000000',fromAmountUSD:'10',toAmountUSD:'10'
    }}} as unknown as Offer
  }
  const primary=async(p:Pair)=>({circle:true as const,pair:p,time:Date.now(),reserve:10n,fee:51000n,
    step:{estimate:{toAmount:'9949000',toAmountMin:'9949000'}}})
  const unavailable=async()=>{throw Error('Offline')}
  assert.ok('circle' in await bridgeQuote(testPair,fallback,primary))
  assert.equal(calls,0)
  await bridgeQuote(testPair,fallback,unavailable)
  await bridgeQuote(pair(56,'BNB'),fallback,primary)
  assert.equal(calls,2)
  await assert.rejects(bridgeQuote({...testPair,amount:20000000n},fallback,unavailable),/costs/)
  await assert.rejects(bridgeQuote(testPair,unavailable,unavailable))
  if(process.env.LIVE_BRIDGE==='1'){
    for(const {id} of networks.slice(1).filter(c=>c.id!==56)){
      for(const reverse of [true,false]){
        const p=pair(id,'USDC',reverse)
        const offer=await circleQuote(p)
        const sizes=[1,5,10,50,100,500].filter(n=>offer.fee*10n<=BigInt(n)*1000000n)
        console.log(p.from,p.to,'fee',offer.fee,'eligible sizes',sizes.join(','))
      }
    }
  }
}
test().then(()=>console.log('Hybrid routing checks passed')).catch(e=>{console.error(e);process.exitCode=1})
