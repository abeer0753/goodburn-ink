import assert from 'node:assert/strict'
import { parseListing, pinnedRegistry, referenceUSD, xstocksMarket } from './xstocks'
import stocks from '../src/defi/stocks.json'

const deployment = {network:'Ink',chainId:57073,address:stocks[0].address}
const entry = {symbol:'NVDAx',name:'NVIDIA xStock',isTradingHalted:false,deployments:[deployment]}
assert.equal(parseListing(entry)?.name,'NVIDIA')
assert.equal(parseListing({...entry,isTradingHalted:true})?.halted,true)
assert.equal(parseListing({...entry,deployments:[{...deployment,chainId:1}]}),undefined)
assert.equal(parseListing({...entry,deployments:[deployment,deployment]}),undefined)
for(const invalid of [null,0,-1,Infinity,'123',undefined]) assert.equal(referenceUSD(invalid),undefined)
assert.equal(referenceUSD(245.67),245.67)

async function test() {
  const original = globalThis.fetch
  let prices=0
  try {
    globalThis.fetch=async input=>{
      const url=new URL(String(input))
      if(url.pathname.endsWith('/price-data')) {
        prices++
        return Response.json({quote:245.67})
      }
      const page=Number(url.searchParams.get('page'))
      return Response.json({nodes:page===0?[entry]:[],page:{currentPage:page,hasNextPage:false}})
    }
    const pagedFetch = globalThis.fetch
    globalThis.fetch = async input => {
      if (String(input).endsWith('/NVDAx')) return Response.json(entry)
      if (String(input).endsWith('/' + stocks[1].symbol)) return Response.json({...entry,symbol:stocks[1].symbol})
      throw Error('Upstream timeout')
    }
    assert.deepEqual((await pinnedRegistry()).map(row=>row.symbol), ['NVDAx'])
    globalThis.fetch = pagedFetch
    const [result]=await Promise.all([xstocksMarket(),xstocksMarket()])
    assert.equal(result.status,200)
    assert.ok('rows' in result.data)
    assert.equal(result.data.rows[0].usd,245.67)
    await xstocksMarket()
    assert.equal(prices,1)
  } finally {globalThis.fetch=original}
}
test().then(()=>console.log('Ink registry, quote validation and cache passed')).catch(e=>{console.error(e);process.exitCode=1})
