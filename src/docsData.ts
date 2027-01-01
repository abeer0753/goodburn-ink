import { guides } from './guides'
import artifact from '../contracts/out/GoodBurn.sol/GoodBurn.json'

export const groups=['Start here','Pay a bill','Request help','Fund your wallet','Protocol','Developers','Security','Transparency','Ecosystem','Resources','Support']
export const pages=groups.flatMap(group=>guides.filter(g=>g[0]===group))
export const url=(id:string)=>id==='intro'?'/docs/':'/docs/'+id+'/'
export const entries=artifact.abi.filter(e=>['function','event','error'].includes(e.type)).map(e=>{
  type Field={type:string,name:string,indexed?:boolean,components?:Field[]}
  const item=e as {type:string,name:string,inputs:Field[],outputs?:Field[],stateMutability?:string}
  function params(fields:Field[]):string{return fields.map(f=>[f.components?'('+params(f.components)+')':f.type,f.indexed?'indexed':'',f.name].filter(Boolean).join(' ')).join(', ')}
  return item.type+' '+item.name+'('+params(item.inputs)+') '+(item.stateMutability||'')+(item.outputs?.length?' → '+params(item.outputs):'')
}).sort()
export const example=`// Run in a Vite module under src/
import { createPublicClient, http, formatUnits } from 'viem'
import { ink } from 'viem/chains'
import { GOODBURN_ADDRESS, GOODBURN_ABI } from './contract'

const client = createPublicClient({ chain: ink, transport: http() })
if (!GOODBURN_ADDRESS || await client.getChainId() !== 57073)
  throw new Error('Check the Ink deployment')

const bill = await client.readContract({
  address: GOODBURN_ADDRESS,
  abi: GOODBURN_ABI,
  functionName: 'getBill',
  args: [1n],
}) as { amount: bigint, funded: bigint }

console.log(formatUnits(bill.amount - bill.funded, 6))`
export function markdown(g:typeof pages[number]){
 const [,id,title,lead,...parts]=g
 return ['# '+title,lead,...parts.map(s=>'## '+s.replace('|','\n\n')),id==='abi'?entries.join('\n\n'):id==='integrate'?'~~~ts\n'+example+'\n~~~':''].join('\n\n')
}
