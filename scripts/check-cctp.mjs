import {createPublicClient,http,parseAbi} from 'viem'
import * as chains from 'viem/chains'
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
await Promise.all(['ink','arbitrum','mainnet','optimism','base','polygon','avalanche','arc','bsc'].map(async name=>{
const chain=chains[name]
const client=createPublicClient({chain,transport:http(name==='ink'?'https://rpc-gel.inkonchain.com':undefined,{timeout:7000,retryCount:0})})
try{
const id=await client.getChainId()
const [domain,token]=tokens[id]
if(!domain&&domain!==0)return console.log(name,id)
const opts={address:'0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',abi:parseAbi(['function remoteTokenMessengers(uint32) view returns (bytes32)','function burnLimitsPerMessage(address) view returns (uint256)'])}
const limit=await client.readContract({...opts,address:'0xfd78EE919681417d192449715b2594ab58f5D002',functionName:'burnLimitsPerMessage',args:[token]})
const remote=await Promise.all((id===57073?[0,1,2,3,6,7,26]:[21]).map(d=>client.readContract({...opts,functionName:'remoteTokenMessengers',args:[d]})))
console.log(name,id,limit,remote.map(x=>x.slice(-8)))
}catch(e){console.log(name,chain.rpcUrls.default.http[0],e.shortMessage,e.details?.slice(0,80))}
}))
