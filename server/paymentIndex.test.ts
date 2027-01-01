import assert from 'node:assert/strict'
import {test} from 'node:test'
import {accountPayments,scanPayments,type Payment} from './paymentIndex.ts'
const base:Payment={id:1n,payer:'A',amount:40n,hash:'a',index:0,block:1n,funded:40n,total:100n}
const end:Payment={id:1n,payer:'C',amount:100n,hash:'c',index:1,block:2n,note:'thanks'}
test('40 + 30 + 30 across checkpoints, duplicate log and closing note',()=>{
  const first=accountPayments({},[base,base,{...base,payer:'B',hash:'b',amount:30n,funded:70n}])
  const last=accountPayments(first.partial,[{...base,payer:'C',hash:'c',amount:30n,funded:100n},end])
  assert.deepEqual([...first.payments,...last.payments].map(p=>[p.payer,p.amount]),[['A',40n],['B',30n],['C',30n]])
  assert.equal(last.payments[0].note,'thanks')
  assert.deepEqual(last.partial,{})
  assert.equal(first.partial['1'],'70')
})
test('payBill closes remainder and batch IDs share one hash',()=>{
 const result=accountPayments({'1':'40'},[end,{...end,index:2,id:2n}])
 assert.deepEqual(result.payments.map(p=>p.amount),[60n,100n])
})
test('missing contribution and incomplete closing receipt fail closed',()=>{
 assert.throws(()=>accountPayments({},[{...base,funded:70n}]))
 assert.throws(()=>accountPayments({},[{...base,total:40n}]))
})
test('failed second RPC chunk cannot advance progress',async()=>{
 const partial={'1':'40'}
 const rpc={getLogs:async({fromBlock}:{fromBlock:bigint})=>{if(fromBlock===1000n)throw Error('rpc');return []}}
 await assert.rejects(scanPayments(rpc as unknown as Parameters<typeof scanPayments>[0],'0x01',57073,0n,1100n,partial,async()=>''),/rpc/)
 assert.deepEqual(partial,{'1':'40'})
})
