import {parseAbi, type PublicClient, type Address} from 'viem'

const events = parseAbi([
  'event BillPaid(uint256 indexed id, address indexed payer, address indexed requester, uint256 amount, string txNote, uint256 timestamp)',
  'event BillContribution(uint256 indexed id, address indexed contributor, uint256 amount, uint256 funded, uint256 total)',
])
export type Progress = Record<string,string>
export type Payment = {
  id: bigint; amount: bigint; payer: string; hash: string; index:number; block: bigint
  funded?: bigint; total?:bigint; note?:string; timestamp?:bigint; requester?:string
}

// Only incomplete bills carry state between ranges. A closing contribution emits
// both events. Keep its actual delta and attach the note from the closing event.
export function accountPayments(previous:Progress, logs:Payment[]) {
  const partial={...previous}
  const payments:Payment[]=[]
  const closed=new Map<string,Payment>()
  const seen=new Set<string>()
  for(const log of logs){
    const key=log.hash+':'+log.index
    if(seen.has(key)) continue
    seen.add(key)
    const id=String(log.id)
    const before=BigInt(partial[id]??0)
    const closing=log.hash+':'+id
    if(log.funded!==undefined){
      if(!log.total || log.amount<=0n || before+log.amount!==log.funded || log.funded>log.total)
        throw Error('Inconsistent contribution history for bill '+id)
      const payment={...log}
      payments.push(payment)
      if(log.funded===log.total) closed.set(closing,payment)
      partial[id]=String(log.funded)
    }else{
      const last=closed.get(closing)
      if(last){
        if(last.payer!==log.payer || before!==log.amount) throw Error('Closing payment mismatch')
        Object.assign(last,{note:log.note,requester:log.requester,timestamp:log.timestamp})
        closed.delete(closing)
      }else{
        if(log.amount<=before) throw Error('Invalid closing amount')
        payments.push({...log,amount:log.amount-before})
      }
      delete partial[id]
    }
  }
  if(closed.size) throw Error('Incomplete closing receipt')
  return {partial,payments}
}

export function firstPaymentBlock(address:string){
  return address.toLowerCase()==='0xb3a0bc75aaf3796b6b318db5944348efc99eb465'?65192609n:0n
}

export async function scanPayments(client:Pick<PublicClient,"getLogs"|"getBlock">,address:Address,chainId:number,from:bigint,to:bigint,previous:Progress,requester:(id:bigint)=>Promise<string>){
  const logs:Payment[]=[]
  for(let start=from;start<=to;start+=1000n){
    const batch=await client.getLogs({address,events,strict:true,fromBlock:start,toBlock:start+999n<to?start+999n:to})
    for(const log of batch){
      const common={hash:log.transactionHash,index:log.logIndex,block:log.blockNumber,id:log.args.id,amount:log.args.amount}
      if(log.eventName==='BillContribution') logs.push({...common,payer:log.args.contributor,funded:log.args.funded,total:log.args.total})
      else logs.push({...common,payer:log.args.payer,requester:log.args.requester,note:log.args.txNote,timestamp:log.args.timestamp})
    }
  }
  logs.sort((a,b)=>Number(a.block-b.block)||a.index-b.index)
  const {partial,payments}=accountPayments(previous,logs)
  const rows=[]
  for(const p of payments){
    const timestamp=p.timestamp??(await client.getBlock({blockNumber:p.block})).timestamp
    rows.push({key:chainId+':'+p.hash+':'+p.index,payload:{
      billId:String(p.id),payer:p.payer.toLowerCase(),requester:(p.requester??await requester(p.id)).toLowerCase(),
      amount:String(p.amount),txNote:p.note??'',timestamp:String(timestamp),txHash:p.hash,chainId,
    }})
  }
  return {partial,rows}
}
