import stocks from '../src/defi/stocks.json'

const base = 'https://api.xstocks.fi/api/v2/public/assets'
type Listing = {symbol:string; name:string; address:string; halted:boolean; usd?:number}
type Asset = {symbol:string; name:string; isTradingHalted:boolean; deployments:{network:string;chainId:number;address:string}[]}
type Page = {nodes:Asset[]; page:{currentPage:number;hasNextPage:boolean}}

async function read(path:string) {
  const response = await fetch(base + path, {signal:AbortSignal.timeout(6500)})
  if (!response.ok) throw Error('Registry HTTP ' + response.status)
  return response.json()
}

export function parseListing(asset:Asset):Listing | undefined {
  const ink = asset.deployments?.filter(d=>d.network==='Ink' && d.chainId===57073)
  if (ink?.length !== 1 || !/^0x[0-9a-f]{40}$/i.test(ink[0].address) || /^0x0{40}$/i.test(ink[0].address)
    || !/^[a-z0-9.-]{1,24}x$/i.test(asset.symbol) || typeof asset.name !== 'string') return
  return {symbol:asset.symbol, name:asset.name.replace(/ xStock$/,'').slice(0,100),
    address:ink[0].address.toLowerCase(),halted:asset.isTradingHalted!==false}
}

export function referenceUSD(value:unknown) {
  return typeof value==='number' && Number.isFinite(value) && value>0 ? value : undefined
}

async function registry() {
  const entries = new Map<string, Listing>()
  const conflicts = new Set<string>()
  // Leave room for contract-specific lookups and quotes on a Worker cache miss.
  for(let page=0;page<16;page+=4) {
    const pages = await Promise.all([0,1,2,3].map(async offset=>{
      const index=page+offset
      const data=await read('?network=Ink&pageSize=100&page='+index) as Page
      if(data.page.currentPage!==index || !Array.isArray(data.nodes) || typeof data.page.hasNextPage!=='boolean') throw Error('Invalid page')
      return data
    }))
    for(const data of pages) {
      for(const item of data.nodes) {
        const row=parseListing(item)
        if(!row) continue
        const prior=entries.get(row.symbol)
        if(prior && (prior.address!==row.address || prior.halted!==row.halted)) conflicts.add(row.symbol)
        entries.set(row.symbol,row)
      }
      if(!data.page.hasNextPage) return [...entries.values()].filter(r=>!conflicts.has(r.symbol))
    }
  }
  throw Error('Incomplete registry')
}

export async function pinnedRegistry() {
  const rows: Listing[] = []
  for (let i = 0; i < stocks.length; i += 5) {
    await Promise.all(stocks.slice(i, i + 5).map(async stock => {
      try {
        const row = parseListing(await read('/' + stock.symbol) as Asset)
        if (row?.symbol === stock.symbol && row.address === stock.address.toLowerCase()) rows.push(row)
      } catch {
        // A missing listing stays untradeable without blocking the other assets.
      }
    }))
  }
  return rows.sort((a,b) => a.symbol.localeCompare(b.symbol))
}

let directory: {rows:Listing[]; until:number; partial:boolean} | undefined
async function refresh() {
  if(!directory || directory.until<=Date.now()) {
    let rows = await registry().catch(() => [])
    const partial = !rows.length
    if (partial) rows = await pinnedRegistry()
    if(!rows.length) throw Error('Empty registry')
    directory={rows,partial,until:Date.now()+(partial ? 60000 : 300000)}
  }
  const rows=directory.rows.map(row=>({...row}))
  const tracked=rows.filter(row=>stocks.some(s=>s.symbol===row.symbol && s.address.toLowerCase()===row.address))
  for(let i=0;i<tracked.length;i+=5) {
    await Promise.all(tracked.slice(i,i+5).map(async row=>{
      try {
        const data=await read('/'+row.symbol+'/price-data') as {quote:unknown}
        row.usd=referenceUSD(data.quote)
      } catch { /* A price outage should not discard the registry. */ }
    }))
  }
  return {rows,partial:directory.partial,checkedAt:Date.now()}
}

let cached:Awaited<ReturnType<typeof refresh>> | undefined
let pending:ReturnType<typeof refresh> | undefined
export async function xstocksMarket(shareRequests = true) {
  try {
    if(!cached || cached.checkedAt+60000<=Date.now()) {
      // Workers cannot share in-flight network I/O across request contexts.
      if (shareRequests) {
        pending ??= refresh().finally(()=>{pending=undefined})
        cached=await pending
      } else {
        cached=await refresh()
      }
    }
    return {status:200,data:cached}
  } catch {
    return {status:503,data:{error:'Ink xStocks registry unavailable'}}
  }
}
