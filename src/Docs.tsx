import { InkMark } from './components/InkBrand'
import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,ArrowRight,ArrowLeft,Search,Menu,X,ChevronDown,Copy,Moon,Sun,Wallet,FileText,Layers,Code2} from 'lucide-react'
import {GOODBURN_ADDRESS, USDC_ADDRESS, addressUrl,isMainnetReady} from './contract'
import {pages,groups,url,example,entries,markdown} from './docsData'
import {GoodBurnLogo} from './components/GoodBurnLogo'
import './docs.css'

const path=location.pathname.split('/')[2]
const legacy=location.hash.slice(1).split('/')
const index=pages.findIndex(g=>g[1]===(path||legacy[0]||'intro'))
const page=pages[Math.max(index,0)]
const [group,id,title,lead,...sections]=page
const repo='https://github.com/abeer0753/goodburn-ink'
const links=[['GitHub',repo],['Ink docs','https://docs.inkonchain.com/'],['Ink Explorer','https://explorer.inkonchain.com'],['GoodBurn on X','https://x.com/GoodBurn_app'],['Support','mailto:support@goodburn.online']]
const resources=<>{links.map(([label,href])=><a key={href} href={href}>{label} ↗</a>)}</>
const toc=sections.map((s,i)=><a key={i} href={'#topic-'+i}>{s.split('|')[0]}</a>)
const stages=[['Request','review'],['Review','roles'],['Fund','partial'],['Settle','treasury'],['Verify','proof']]

export default function Docs(){
 const [query,setQuery]=useState('')
 const [filter,setFilter]=useState(new URLSearchParams(location.search).get('q')||'')
 const [open,setOpen]=useState(false)
 const [dark,setDark]=useState(document.documentElement.dataset.theme==='dark')
 const [notice,setNotice]=useState('')
 const input=useRef<HTMLInputElement>(null)
 const pane=useRef<HTMLElement>(null)
 const terms=query.trim().toLowerCase().split(/\s+/)
 const match=(s:string)=>terms.every(t=>s.toLowerCase().includes(t))
 const abiMatch=entries.some(match)
 const results=pages.filter(g=>match(g.join(' '))||(g[1]==='abi'&&abiMatch))
 const filtered=entries.filter(s=>filter.trim().toLowerCase().split(/\s+/).every(t=>s.toLowerCase().includes(t)))
 function close(){setOpen(false);setQuery('')}
 async function copy(value:string){
   try{await navigator.clipboard.writeText(value);setNotice('Copied')}catch{setNotice('Clipboard unavailable. Select the text manually.')}
   setTimeout(()=>setNotice(''),2100)
 }
 useEffect(()=>{
   if(!path&&legacy[0]&&index>=0)history.replaceState(null,'',url(id)+(legacy[1]?'#topic-'+legacy[1]:''))
   document.title=(index<0?'Guide not found':title)+' · GoodBurn Docs'
   document.getElementById(location.hash.slice(1))?.scrollIntoView()
   const active=document.querySelector<HTMLElement>('.gbdocs nav [aria-current]')
   if(active&&active.getBoundingClientRect().bottom>innerHeight)active.scrollIntoView({block:'center'})
   function key(e:KeyboardEvent){
     if(e.key==='Escape')close()
     if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(true);requestAnimationFrame(()=>input.current?.focus())}
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 },[])
 return <div className="gbdocs">
 <header><button aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button><a href="/docs/"><GoodBurnLogo compact/><span className="gd-label">Docs</span></a>
 <button aria-label="Change theme" className="gd-theme" onClick={()=>{const t=dark?'light':'dark';document.documentElement.dataset.theme=t;setDark(!dark);try{localStorage.setItem('goodburn-theme',t)}catch{}}}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button>
 <a href="/swipe">Open app <ArrowUpRight size={16}/></a></header>
 <div className="gd-body">
 <nav className={open?'visible':''} aria-label="Documentation">
 <label><Search size={16}/><input ref={input} type="search" aria-label="Search docs" placeholder="Search docs" value={query} onChange={e=>setQuery(e.target.value)}/><kbd>Ctrl K</kbd></label>
 {query&&<p role="status">{results.length?results.length+' results':'No matches. Try “USDC” or “receipt”.'}</p>}
 {groups.map(name=>{const items=results.filter(g=>g[0]===name)
 return items.length>0&&<details key={name+!!query} open={!!query||group===name||name==='Start here'||(id==='intro'&&['Pay a bill','Request help'].includes(name))}><summary>{name}<ChevronDown size={15}/></summary>{items.map(g=><a key={g[1]} href={url(g[1])+(query&&g[1]==='abi'&&abiMatch?'?q='+encodeURIComponent(query):'')} aria-current={g[1]===id?'page':undefined}>{g[2]}{query&&<small>{g.slice(3).find(match)?.replace('|',' · ').slice(0,95)||g[3]}</small>}</a>)}</details>})}
 <div className="gd-mobile"><strong>Links</strong>{resources}</div>
 </nav>
 <main ref={pane} onScroll={e=>{const el=e.currentTarget;el.style.setProperty('--read',100*el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight)+'%')}}>
 <div className="gd-progress"/>
 {index<0?<article><h1>Guide not found</h1><a href="/docs/">Browse documentation</a></article>:<article>
 <div className="gd-tools"><small>{group}</small><button onClick={()=>copy(location.origin+url(id)+location.hash)}><Copy size={14}/>Copy link</button><a download={id+'.md'} href={'data:text/markdown;charset=utf-8,'+encodeURIComponent(markdown(page))}>Markdown ↓</a></div>
 <h1>{id==='network' && <InkMark avatar />}{title}</h1><p className="gd-lead">{lead}</p>
 {sections.length>0&&<details className="gd-mobile"><summary>On this page <ChevronDown size={15}/></summary>{toc}</details>}
 {id==='intro'&&<div className="gd-paths">{['pay','request','network','integrate'].map((slug,i)=>{const Icon=[Wallet,FileText,Layers,Code2][i];return <a key={slug} href={url(slug)}>{slug==='network'?<InkMark avatar />:<Icon size={22}/>}<ArrowUpRight size={17}/><b>{['Pay a bill','Request help','Verify addresses','Build with GoodBurn'][i]}</b>{['Full or partial payments','Prepare your first request','Ink Mainnet and USDC','Read the contract with viem'][i]}</a>})}</div>}
 {id==='network'&&<>{[['GoodBurn',isMainnetReady()?GOODBURN_ADDRESS:''],['USDC',USDC_ADDRESS]].map(([name,addr])=><p key={name}><b>{name}</b><br/>{addr?<a href={addressUrl(addr)}>{addr} ↗</a>:'Deployment not configured'}</p>)}<a href="https://docs.inkonchain.com/general/network-information">Ink network information ↗</a></>}
 {sections.map((s,i)=>{const [heading,body]=s.split('|');return <section key={heading} id={'topic-'+i}><h2><a href={'#topic-'+i}>{heading}</a></h2><p>{body}</p>{id==='integrate'&&!i&&<><button onClick={()=>copy(example)}>Copy code</button><pre>{example}</pre></>}</section>})}
 {id==='architecture'&&<div className="gd-flow">{stages.map(([label,slug],i)=><a key={slug} href={url(slug)}>{i?'→ ':''}{label}</a>)}</div>}
 {id==='abi'&&<><label><Search size={16}/><input placeholder="Filter functions, events and errors" aria-label="Filter ABI" value={filter} onChange={e=>setFilter(e.target.value)}/></label><p>{filtered.length} entries</p>{filtered.map(s=><pre key={s}>{s}</pre>)}</>}
 {id==='brand'&&<div className="gd-flow">{['light-symbol','dark-symbol','light-logo','dark-logo'].map(s=><a key={s} download href={'/goodburn/brand/'+s+'.svg'}>{s} ↓</a>)}</div>}
 {['help','incident'].includes(id)&&<a href="mailto:support@goodburn.online">support@goodburn.online ↗</a>}
 {id==='request'&&<a href="/upload">Start a request ↗</a>}
 {id==='pay'&&<a href="/swipe">Browse bills ↗</a>}
 <div className="gd-meta">Updated {__DOC_DATE__} · <a href={repo+'/edit/main/src/guides.ts'}>Edit on GitHub ↗</a></div>
 <footer>{index>0&&<a href={url(pages[index-1][1])}><ArrowLeft size={16}/>{pages[index-1][2]}</a>}{index<pages.length-1&&<a href={url(pages[index+1][1])}>{pages[index+1][2]}<ArrowRight size={16}/></a>}</footer>
 </article>}
 <aside>{sections.length>0&&<><strong>On this page</strong>{toc}</>}<strong>Links</strong>{resources}</aside>
 </main></div>{notice&&<output>{notice}</output>}</div>
}
declare const __DOC_DATE__:string
