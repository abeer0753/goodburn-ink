import assert from 'node:assert/strict'
import {encodeAbiParameters, encodeEventTopics, parseAbi} from 'viem'
import worker from '../workers/api'

async function run(){
 const address='0x1111111111111111111111111111111111111111'
 const payer='0x2222222222222222222222222222222222222222'
 const hash='0x'+'ab'.repeat(32)
 const row={id:'request',chain_id:57073,onchain_bill_id:'7',onchain_contract_address:address,
    amount_usdc:'100',funded_usdc:'0',payout_mode:'external',verification_status:'verified'}
 const topics=encodeEventTopics({
   abi:parseAbi(['event BillContribution(uint256 indexed id,address indexed contributor,uint256 amount,uint256 funded,uint256 total)']),
   eventName:'BillContribution',args:{id:7n,contributor:payer}
 })
 const data=encodeAbiParameters([{type:'uint256'},{type:'uint256'},{type:'uint256'}],[40000000n,40000000n,100000000n])
 const original=globalThis.fetch
 const updates:unknown[][]=[]
 const env={GOODBURN_INK_MAINNET_ADDRESS:address,DB:{
    prepare:(sql:string)=>({bind:(...args:unknown[])=>({args,first:async()=>sql.includes('FROM request_payment_events')?
      (updates.length?{request_id:row.id}:null):sql.includes('SELECT *')?null:row})}),
    batch:async(statements:{args:unknown[]}[])=>{
      updates.push(statements[1].args)
      return [{},{meta:{changes:1}}]
    }
 }} as unknown as Parameters<typeof worker.fetch>[1]
 const post=(paidBy:string)=>worker.fetch(new Request('https://goodburn.example/api/requests/request/pay',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({txHash:hash,paidBy,fullPay:true,amountUsdc:'100'})
 }),env,{} as Parameters<typeof worker.fetch>[2])
 try{
   const log={address,topics,data,logIndex:'0x3'}
   const receipt={status:'0x1',transactionHash:hash,logs:[log]}
   globalThis.fetch=async()=>Response.json({result:{...receipt,transactionHash:'0x'+'ff'.repeat(32)}})
   assert.equal((await post(payer)).status,409)
   globalThis.fetch=async()=>Response.json({result:{...receipt,logs:[{...log,removed:true}]}})
   assert.equal((await post(payer)).status,409)
   globalThis.fetch=async()=>Response.json({result:receipt})
   row.amount_usdc='99'
   assert.equal((await post(payer)).status,409)
   row.amount_usdc='100'
   assert.equal(updates.length,0)
   assert.equal((await post(address)).status,409)
   assert.equal((await post(payer)).status,200)
   assert.deepEqual(updates[0].slice(0,3),['40',payer,hash])
   assert.equal(updates[0][4],'awaiting_donor')
   assert.equal((await post(payer)).status,200)
   assert.equal(updates.length,1)
   console.log('Worker verified payer, contribution amount, pending state and replay passed')
 }finally{globalThis.fetch=original}
}
void run()
