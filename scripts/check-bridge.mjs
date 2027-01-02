import { setTimeout as wait } from 'node:timers/promises'
const ink=57073
const tokens={
  57073:[21,'0x2D270e6886d130D724215A266106e6832161EAEd'],
  1:[0,'0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'],
  42161:[3,'0xaf88d065e77c8cc2239327c5edb3a432268e5831'],
  10:[2,'0x0b2c639c533813f4aa9d7837caf62653d097ff85'],
  137:[7,'0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359'],
  43114:[1,'0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E'],
  8453:[6,'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'],
  5042:[26,'0x3600000000000000000000000000000000000000'],
  56:[null,'0x'+'0'.repeat(40)]
}
const addr='0x0000000000000000000000000000000000000001'
async function quote(f,t,amount,cctp,native){
 const a=id=>native&&id!==ink?tokens[56][1]:tokens[id][1]
 const q=new URLSearchParams({fromChain:f,toChain:t,fromToken:a(f),toToken:a(t),fromAddress:addr,toAddress:addr,fromAmount:amount,integrator:'GoodBurnInk',slippage:'0.005'})
 if(cctp)q.set('allowBridges','cctp,cctpFast')
 const r=await fetch('https://li.quest/v1/quote?'+q,{signal:AbortSignal.timeout(12000)})
 const s=await r.json()
 if(r.status===429){console.error('Rate limited. Stop.');process.exit(1)}
 if(!r.ok)return r.status+':'+s.message?.slice(0,38)
 const x=s.action
 if(!s.transactionRequest?.data||x.fromChainId!==f||x.toChainId!==t||x.fromToken.address.toLowerCase()!==a(f).toLowerCase()||x.toToken.address.toLowerCase()!==a(t).toLowerCase()||x.fromAmount!==amount||!x.toAddress||x.toAddress.toLowerCase()!==addr||!(BigInt(s.estimate.toAmountMin)>0n))return 'invalid'
 return [s.tool,Number(s.estimate.toAmountMin)/10**x.toToken.decimals,s.estimate.gasCosts?.[0]?.token.symbol,s.estimate.executionDuration].join('/')
}
const mode=process.argv[2]||'check'
for(const id of [42161,10,8453,137,43114,5042,1,56]){
 for(const [f,t] of [[id,ink],[ink,id]]){
 try{
 const native=id===56||mode==='native'
 if(mode==='native'&&[56,5042].includes(id))continue
 const fees=mode==='check'&&!native?await fetch('https://iris-api.circle.com/v2/burn/USDC/fees/'+tokens[f][0]+'/'+tokens[t][0]+'?forward=true').then(r=>r.json()).then(a=>a.map?.(v=>v.finalityThreshold+':'+v.minimumFee+'+'+v.forwardFee?.high).join(',')||JSON.stringify(a).slice(0,60)):''
 const amounts=mode==='range'?[1,5,10,50,100,500]:[10]
 const results=[]
 for(const n of amounts){
 const amount=native&&f!==ink?String(BigInt(n)*({56:1000000000000000n,137:5000000000000000000n,43114:50000000000000000n}[id]??300000000000000n)):String(n*1000000)
 results.push(await quote(f,t,amount,mode==='check'&&!native,native))
 await wait(350)
 }
 console.log(f,t,fees,results.join(' '))
 }catch(e){console.log(f,t,e.message)}
 }
}
