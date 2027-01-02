import { useEffect, useState } from 'react'
import { ArrowUpRight, Bookmark, Grid2X2, List, Search, SlidersHorizontal } from 'lucide-react'
import { formatUnits } from 'viem'
import { CATEGORIES, type Bill } from '../types'
import { isDonorEligible } from '../donorEligibility'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { useEffectiveAccount } from '../hooks/useDevAccount'
import { amountRaw } from '../defi/assets'
import './giving.css'

const money = (n: bigint) => Number(formatUnits(n,6)).toLocaleString('en-US',{maximumFractionDigits:6})
const remaining = (b: Bill) => b.amount - b.funded
const modes = ['All','Almost funded','Ending soon','Wallet match'] as const
const key = 'goodburn_bookmarks'
function readSaved(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')) }
  catch { return new Set() }
}

export function ExploreTab({bills, loading, failed, retry, pay}: {
  bills: Bill[]; loading: boolean; failed: boolean; retry:()=>void; pay:(b:Bill)=>void
}) {
  const {address} = useEffectiveAccount()
  const wallet = useUSDCBalance(address)
  const [query, search] = useState('')
  const [category, choose] = useState('All')
  const [mode, select] = useState<typeof modes[number]>('All')
  const [budget, limit] = useState('')
  const [sort, order] = useState('Newest')
  const [list, setList] = useState(false)
  const [filters, toggle] = useState(false)
  const [saved, setSaved] = useState(readSaved)
  const [error, setError] = useState('')
  const [now, tick] = useState(()=>Math.floor(Date.now()/1000))
  useEffect(()=>{
    const timer = setInterval(()=>tick(Math.floor(Date.now()/1000)),15000)
    return ()=>clearInterval(timer)
  },[])
  function save(id:string) {
    const next=readSaved()
    if(next.has(id)) next.delete(id)
    else next.add(id)
    try {
      localStorage.setItem(key,JSON.stringify([...next]))
      setSaved(next)
      setError('')
    } catch { setError('Could not save this bill on this device.') }
  }
  const max = amountRaw(budget,6)
  const ready = !!address && !wallet.isLoading && !wallet.isError
  const rows = bills.filter(b=>{
    if(!isDonorEligible(b) || remaining(b)<=0n || (b.deadline>0n && b.deadline<=now))return false
    if(address && [b.requester,b.payoutAddress].some(a=>a?.toLowerCase()===address.toLowerCase()))return false
    if(category!=='All' && b.category!==category)return false
    if(budget && remaining(b)>max)return false
    if(mode==='Wallet match' && (!ready || remaining(b)>wallet.raw))return false
    if(mode==='Almost funded' && b.funded*5n<b.amount*4n)return false
    if(mode==='Ending soon' && (!b.deadline || b.deadline>now+604800))return false
    return [b.title,b.category,b.pitch,b.requestId].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  }).sort((a,b)=>Number(mode==='Ending soon'?a.deadline-b.deadline:sort==='Lowest remaining'?remaining(a)-remaining(b):b.id-a.id))
  const filterCount=Number(category!=='All')+Number(!!budget)+Number(sort!=='Newest')
  function clear(){search('');choose('All');limit('');order('Newest');select('All')}
  return <section className="gb-browse">
    <header><h1>Explore</h1><div className="gb-layout">
      <button aria-label="Grid view" aria-pressed={!list} onClick={()=>setList(false)}><Grid2X2 size={17}/></button>
      <button aria-label="List view" aria-pressed={list} onClick={()=>setList(true)}><List size={18}/></button>
    </div></header>
    <div className="gb-search">
      <label><Search size={18}/><input type="search" aria-label="Search bills" placeholder="Search bills or categories" value={query} onChange={e=>search(e.target.value)}/></label>
      <button aria-expanded={filters} aria-label="Filters" onClick={()=>toggle(!filters)}><SlidersHorizontal size={16}/><span>Filters</span>{filterCount||''}</button>
    </div>
    {filters && <div className="gb-filters">
      <label>Category<select value={category} onChange={e=>choose(e.target.value)}>{['All',...CATEGORIES].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Max remaining · USDC<input inputMode="decimal" placeholder="Any amount" value={budget} onChange={e=>limit(e.target.value)}/></label>
      <label>Sort by<select value={mode==='Ending soon'?'Deadline':sort} disabled={mode==='Ending soon'} onChange={e=>order(e.target.value)}>{mode==='Ending soon'&&<option>Deadline</option>}<option>Newest</option><option>Lowest remaining</option></select></label>
      <div>{[5,10,25,50].map(n=><button key={n} aria-pressed={budget===String(n)} onClick={()=>limit(budget===String(n)?'':String(n))}>${n}</button>)}</div>
    </div>}
    <div className="gb-modes">{modes.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>select(m)}>{m}</button>)}</div>
    <div className="gb-count"><span>{rows.length} open {rows.length===1?'bill':'bills'}{mode==='Ending soon'?' · Next 7 days':''}{mode==='Wallet match'&&ready?' · '+money(wallet.raw)+' USDC available':''}</span>
      {!!(filterCount||query||mode!=='All')&&<button onClick={clear}>Clear filters</button>}</div>
    {error&&<p role="alert">{error}</p>}
    {loading && !bills.length ? <p role="status">Loading bills…</p> : failed && !bills.length ? <p role="alert">Could not load bills. <button onClick={retry}>Retry</button></p>
      : budget && !max ? <p role="status">Enter a positive USDC amount with up to six decimals.</p>
      : mode==='Wallet match' && !ready ? <p role="status">{!address?'Connect your wallet at the top right to match bills to your Ink USDC balance.':wallet.isLoading?'Checking balance…':'Balance unavailable.'}</p>
      : !rows.length ? <div className="gb-empty"><Search size={22}/><h2>{filterCount||query||mode!=='All'?'No matching bills':'No open bills yet'}</h2><p>{filterCount||query||mode!=='All'?'Try a different category or budget.':'New verified requests will appear here.'}</p></div>
      : <div className={'gb-results'+(list?' as-list':'')}>{rows.map(b=>{
        const id=b.requestId!, marked=saved.has(id)
        return <article key={id}>
          <div className="gb-bill-body">
            <div className="gb-kind">{b.category||'Other'}{b.deadline>0n&&<span>Due {new Date(Number(b.deadline)*1000).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span>}
              <button aria-label={marked?'Remove from saved':'Save bill'} aria-pressed={marked} onClick={()=>save(id)}><Bookmark size={18} fill={marked?'currentColor':'none'}/></button>
            </div>
            <h2>{b.title||'Bill #'+b.id}</h2><p>{b.pitch}</p>
          </div>
          <div className="gb-bill-foot">
            <progress aria-label="Funded" max={100} value={Number(b.funded*100n/b.amount)}/>
            <div><span><b>${money(remaining(b))}</b> left</span><button onClick={()=>pay(b)}>Support <ArrowUpRight size={15}/></button></div>
          </div>
        </article>
      })}</div>}
  </section>
}
