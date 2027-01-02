import { useStockRegistry } from './useStockRegistry'
import { useEffect, useSyncExternalStore, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAccount, useBalance, useReadContracts } from 'wagmi'
import { erc20Abi, formatUnits } from 'viem'
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Search,
  Star,
  Wallet,
  ArrowLeftRight,
  ChartNoAxesCombined,
  ChevronDown,
  Sparkles,
  LayoutGrid,
} from 'lucide-react'
import type { ActivityItem, Bill, Tab } from '../types'
import { txUrl, GOODBURN_ADDRESS } from '../contract'
import { PaySheet } from '../components/PaySheet'
import { plan } from './plan'
import { maxUint256 } from 'viem'
import { stocks, usdc, eth } from './assets'
import { Exchange } from './Exchange'
import { Agent } from './Agent'
import { Chart, dollars, type Point } from './Chart'
import { Token } from './Token'
import './finance.css'
import './workspace.css'

const sections = [
  ['defi', 'Overview', LayoutGrid],
  ['swap', 'Swap', ArrowDownUp],
  ['bridge', 'Bridge', ArrowLeftRight],
  ['xstocks', 'xStocks', ChartNoAxesCombined],
  ['agent', 'Agent', Sparkles],
] as const
const tokens = [usdc, ...stocks]
const history = new Map<string, Point[]>()
const noSamples: Point[] = []
const listeners = new Set<() => void>()
function subscribeHistory(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function usePortfolio() {
  const registry = useStockRegistry()
  const { address } = useAccount()
  const gas = useBalance({ address, chainId: 57073, query: { enabled: !!address, refetchInterval: 30000 } })
  const balances = useReadContracts({
    contracts: tokens.map((s) => ({
      chainId: 57073,
      address: s.address,
      abi: erc20Abi,
      functionName: 'balanceOf' as const,
      args: [address!] as const,
    })),
    query: { enabled: !!address, refetchInterval: 30000 },
  })
  const prices = useQuery({
    queryKey: ['ink-usd'],
    staleTime: 60000,
    refetchInterval: 90000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const r = await fetch('https://li.quest/v1/tokens?chains=57073', { signal })
      if (!r.ok) throw Error()
      const list: { address: string; priceUSD?: string }[] = (await r.json()).tokens['57073']
      return Object.fromEntries(list.map((t) => [t.address.toLowerCase(), Number(t.priceUSD)]))
    },
  })
  const assets = [...tokens, eth].map((s, i) => {
    const raw = s === eth
      ? (gas.isError ? undefined : gas.data?.value)
      : (balances.isError ? undefined : balances.data?.[i]?.result as bigint | undefined)
    const units = address && raw !== undefined ? Number(formatUnits(raw, s.decimals)) : undefined
    const usd = prices.data?.[s.address.toLowerCase()]
    const listing = registry.listing(s.symbol)
    const fallback = Number.isFinite(usd) && usd && usd > 0 && !prices.isError ? usd : undefined
    const price = listing?.usd ?? fallback
    return {
      ...s,
      units,
      name: listing?.name ?? s.name,
      source: listing?.usd ? "xStocks" : fallback ? "LI.FI" : undefined,
      price,
      value: units === 0 ? 0 : price && units !== undefined ? price * units : undefined,
    }
  })
  const total = assets.every((s) => s.value !== undefined)
    ? assets.reduce((sum, s) => sum + s.value!, 0)
    : undefined
  const samples = useSyncExternalStore(subscribeHistory, () =>
    (address && history.get(address)) || noSamples)
  useEffect(() => {
    if (!address || total === undefined) return
    const last = history.get(address) ?? noSamples
    const now = Math.floor(Date.now() / 1000)
    if (!last.length || now - last[last.length - 1][0] >= 25) {
      const sample: Point = [now, total, total, total, total]
      history.set(address, [...last.slice(-2999), sample])
      listeners.forEach(notify => notify())
    }
  }, [address, total, balances.dataUpdatedAt])
  return { assets, total, samples, loading: registry.query.isLoading || balances.isLoading || gas.isLoading || prices.isLoading, prices }
}
type Row = ReturnType<typeof usePortfolio>['assets'][number]
const qty = (n?: number) =>
  n === undefined ? '—' : n.toLocaleString('en-US', { maximumSignificantDigits: 7 })
function AssetName({ row }: { row: Row }) {
  return (
    <span className="df-name">
      <Token symbol={row.symbol} />
      <span>
        {row.symbol}
        <small>{row.name}</small>
      </span>
    </span>
  )
}
function Market({
  children,
  rows,
  choose,
  stock,
  busy,
  loading,
  setBusy,
}: {
  children: React.ReactNode
  setBusy: (v: boolean) => void
  rows: Row[]
  choose: (s: string) => void
  stock: string
  busy: boolean
  loading: boolean
}) {
  const { address } = useAccount()
  const [filter, setFilter] = useState('Explore')
  const trade = useRef<HTMLElement>(null)
  const [buying, setBuying] = useState(true)
  const [search, setSearch] = useState('')
  const [saved, save] = useState<string[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem('gb.ink.watch') || '[]')
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  })
  const registry = useStockRegistry()
  const term = search.trim().toLowerCase()
  const discovered = term && filter === 'Explore' ? registry.rows?.filter(r =>
    !stocks.some(s => s.symbol === r.symbol) && (r.symbol + ' ' + r.name).toLowerCase().includes(term)
  ).slice(0, 20) ?? [] : []
  const active = rows.find((s) => s.symbol === stock)!
  function watch(symbol: string) {
    const next = saved.includes(symbol) ? saved.filter((x) => x !== symbol) : [...saved, symbol]
    save(next)
    try {
      localStorage.setItem('gb.ink.watch', JSON.stringify(next))
    } catch {}
  }
  const shown = rows.filter(
    (s) =>
      (filter === 'Explore' || (filter === 'Watchlist' ? saved.includes(s.symbol) : !!s.units)) &&
      (s.name + ' ' + s.symbol).toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <div className="df-market">
      <section ref={trade} className="fin-card df-detail" aria-label="Trade xStocks">
        <div className="fin-row">
          <h2>Swap xStocks</h2>
          {address && <small>{qty(active.units)} units held</small>}
        </div>
        <div className="df-stock-picker">
          <AssetName row={active} />
          <ChevronDown size={18} />
          <select
            aria-label="Choose xStock"
            disabled={busy}
            value={stock}
            onChange={(e) => choose(e.target.value)}
          >
            {rows.map((s) => (
              <option key={s.symbol} value={s.symbol} disabled={!!registry.pause(s.symbol)}>
                {s.symbol} · {s.name}{registry.pause(s.symbol) ? ' · Paused' : ''}
              </option>
            ))}
          </select>
        </div>
        <small>
          {active.price ? dollars(active.price) + ' · ' + active.source + ' reference' :
            loading ? 'Checking price…' : 'Reference price unavailable'}
        </small>
        <Exchange
          key={stock}
          stock={stock}
          mode="xstocks"
          onBusy={setBusy}
          initialBuy={buying}
          onBuyChange={setBuying}
        />
        {children}
      </section>
      <div className="df-analysis">
        <section className="fin-card df-history" aria-label="Price history">
          <h2>Kraken trade history</h2>
          <small>Trade prices can differ from the reference price and your Ink swap quote.</small>
          <Chart symbol={stock} key={stock} />
        </section>
        <section className="fin-card df-directory">
          <div className="fin-row">
            <h2>Markets</h2>
            <label className="df-search">
              <Search size={16} />
              <input
                aria-label="Search xStocks"
                placeholder="Search assets"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div className="df-tabs">
            {['Explore', 'Watchlist', 'Holdings'].map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
          </div>
          <div className="fin-row">
            <small>Asset ({shown.length + discovered.length})</small>
            <small>{filter === 'Holdings' ? 'Units' : 'Indicative USD'}</small>
          </div>
          <div className="df-scroll">
            {shown.map((s) => (
              <div className="df-stock" key={s.symbol} data-selected={s === active}>
                <button
                  className="df-icon"
                  aria-label={'Watch ' + s.symbol}
                  aria-pressed={saved.includes(s.symbol)}
                  onClick={() => watch(s.symbol)}
                >
                  <Star size={16} fill={saved.includes(s.symbol) ? 'currentColor' : 'none'} />
                </button>
                <button
                  disabled={busy || !!registry.pause(s.symbol)}
                  title={registry.pause(s.symbol)}
                  className="df-asset"
                  aria-pressed={s === active}
                  onClick={() => {
                    choose(s.symbol)
                    trade.current?.scrollIntoView({
                      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                        ? 'instant'
                        : 'smooth',
                      block: 'start',
                    })
                  }}
                >
                  <AssetName row={s} />
                  <span>
                    {filter === 'Holdings' ? qty(s.units) : !registry.listing(s.symbol) ? registry.query.isLoading ? 'Checking…' : 'Unverified' : registry.pause(s.symbol) ? 'Paused' : s.price ? dollars(s.price) + ' · ' + s.source : loading ? '…' : '—'}
                  </span>
                </button>
              </div>
            ))}
            {discovered.map(s => (
              <div className="fin-row" key={s.symbol}>
                <span>{s.symbol} · {s.name}</span>
                <small>{s.halted ? 'Halted' : 'View only'}</small>
              </div>
            ))}
          </div>
          {!shown.length && !discovered.length &&
            (filter === 'Holdings' && !address ? (
              <p>Connect your wallet at the top right to see your holdings.</p>
            ) : (
              <p>
                {search
                  ? 'No matching assets.'
                  : filter === 'Watchlist'
                    ? 'Select a star in Explore to save an asset.'
                    : loading
                      ? 'Reading balances…'
                      : rows.some((s) => s.units === undefined)
                        ? 'Some balances are unavailable.'
                        : 'No xStocks held on Ink.'}
              </p>
            ))}
          {registry.query.isError ? <p role="status">Registry unavailable. Trading paused. <button onClick={()=>registry.query.refetch()}>Retry</button></p>
            : <small>{registry.rows?.length ?? '…'} Ink assets searchable · Indicative prices only.</small>}
        </section>
      </div>
    </div>
  )
}

let pendingStock = ''
export function Hub({
  tab,
  navigate,
  bills,
  refresh,
  activity,
}: {
  tab: Tab
  navigate: (t: Tab) => void
  bills: Bill[]
  refresh: () => void
  activity: ActivityItem[]
}) {
  const { address } = useAccount()
  const [stock, setStock] = useState(
    () => stocks.find((s) => s.symbol === pendingStock)?.symbol ?? stocks[0].symbol,
  )
  const [busy, setBusy] = useState(false)
  const [bill, setBill] = useState<Bill | null>(null)
  const eligible =
    tab === 'xstocks' ? plan(bills, address || '', GOODBURN_ADDRESS, maxUint256, maxUint256, 'All', true) : []
  return (
    <>
      <div className="finance">
        <header>
          <h1>DeFi</h1>
        </header>
        <nav aria-label="DeFi tools">
          {sections.map(([id, label, Icon]) => (
            <button key={id} disabled={busy} aria-pressed={tab === id} onClick={() => navigate(id)}>
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        {tab === 'agent' ? (
          <Agent key={address} bills={bills} refresh={refresh} activity={activity} />
        ) : tab === 'swap' || tab === 'bridge' ? (
          <section className="fin-card df-exchange">
            <h2>{tab === 'swap' ? 'Swap' : 'Bridge'}</h2>
            <Exchange key={tab} mode={tab} onBusy={setBusy} />
          </section>
        ) : (
          <Portfolio
            key={address}
            funding={
              <details className="df-pay">
                <summary>Sell &amp; pay a bill</summary>
                <p>
                  {!address
                    ? 'Connect to see eligible bills.'
                    : eligible.length
                      ? 'Choose a verified bill. Sell for USDC, then confirm the payment separately.'
                      : 'No eligible direct bills right now.'}
                </p>
                {eligible.map((b) => (
                  <button className="df-asset" key={String(b.id)} disabled={busy} onClick={() => setBill(b)}>
                    <span>{b.title}</span>
                    <span>{formatUnits(b.amount - b.funded, 6)} USDC</span>
                  </button>
                ))}
              </details>
            }
            market={tab === 'xstocks'}
            activity={activity}
            stock={stock}
            busy={busy}
            setBusy={setBusy}
            navigate={navigate}
            choose={(symbol) => {
              pendingStock = symbol
              setStock(symbol)
            }}
          />
        )}
      </div>
      {bill && (
        <PaySheet
          bill={bill}
          initialFunding="xstocks"
          initialStock={stock}
          onClose={() => setBill(null)}
          onSuccess={() => {
            setBill(null)
            refresh()
          }}
        />
      )}
    </>
  )
}

function Portfolio({
  funding,
  market,
  activity,
  stock,
  busy,
  setBusy,
  navigate,
  choose,
}: {
  market: boolean
  funding: React.ReactNode
  activity: ActivityItem[]
  stock: string
  busy: boolean
  setBusy: (v: boolean) => void
  navigate: (t: Tab) => void
  choose: (s: string) => void
}) {
  const { address } = useAccount()
  const { assets, total, samples, loading, prices } = usePortfolio()
  const [hidden, hide] = useState(false)
  const payments = activity.filter((a) => a.payer.toLowerCase() === address?.toLowerCase()).slice(0, 4)
  const equities = assets.slice(1, -1)
  const [cash, ether] = [assets[0], assets[assets.length - 1]]
  return (
    <>
      {prices.isError && (
        <div className="fin-row" role="status">
          LI.FI fallback unavailable <button onClick={() => prices.refetch()}>Retry</button>
        </div>
      )}
      {market ? (
        <Market rows={equities} stock={stock} busy={busy} loading={loading} choose={choose} setBusy={setBusy}>
          {funding}
        </Market>
      ) : (
        <div className="df-overview">
          <div>
            <section className="fin-card df-balance">
              <div className="df-caption">
                Portfolio balance{' '}
                {address && (
                  <button
                    className="df-icon"
                    aria-label={hidden ? 'Show balance' : 'Hide balance'}
                    onClick={() => hide(!hidden)}
                  >
                    {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                )}
              </div>
              {address ? (
                <>
                  <div className="df-value" key={String(total)}>
                    {hidden ? '••••••' : total === undefined ? '—' : dollars(total)}
                  </div>
                  <small>
                    {total === undefined
                      ? loading
                        ? 'Reading balances…'
                        : 'Some balances or prices are unavailable.'
                      : 'ETH, USDC and supported xStocks on Ink'}
                  </small>
                  {!hidden && total !== undefined && <Chart samples={samples} />}
                </>
              ) : (
                <>
                  <h2>Your Ink portfolio</h2>
                  <p>Connect your wallet at the top right to see your assets and GoodBurn payments.</p>
                </>
              )}
            </section>
            <section className="fin-card">
              <h2>Assets</h2>
              {[cash, ether, ...equities.filter((s) => s.units)].map((s) => (
                <button
                  key={s.symbol}
                  className="df-asset"
                  onClick={() => {
                    pendingStock = s.symbol
                    navigate(s === cash || s === ether ? 'swap' : 'xstocks')
                  }}
                >
                  <AssetName row={s} />
                  <span>
                    {address
                      ? hidden
                        ? '••••'
                        : s.value === undefined
                          ? '—'
                          : dollars(s.value)
                      : s.price
                        ? dollars(s.price)
                        : '—'}
                    <small>
                      {address ? (hidden ? '••••' : qty(s.units) + ' ' + s.symbol) : 'Market price'}
                    </small>
                  </span>
                </button>
              ))}
            </section>
          </div>
          <div>
            <section className="fin-card">
              <div className="fin-row">
                <h2>xStocks</h2>
                <button className="df-link" onClick={() => navigate('xstocks')}>
                  Explore <ArrowUpRight size={15} />
                </button>
              </div>
              {equities.slice(0, 3).map((s) => (
                <button
                  key={s.symbol}
                  className="df-asset"
                  onClick={() => {
                    pendingStock = s.symbol
                    navigate('xstocks')
                  }}
                >
                  <AssetName row={s} />
                  {s.price ? dollars(s.price) + ' · ' + s.source : loading ? '…' : '—'}
                </button>
              ))}
              <small>xStocks reference prices · LI.FI fallback</small>
            </section>
            <section className="fin-card">
              <div className="fin-row">
                <h2>Recent payments</h2>
                <Wallet size={18} />
              </div>
              {!payments.length && (
                <p>{address ? 'No recent GoodBurn payments.' : 'Your bill payments will appear here.'}</p>
              )}
              {payments.map((a, i) => (
                <div className="fin-row" key={i}>
                  {a.txHash ? (
                    <a href={txUrl(a.txHash)} target="_blank" rel="noreferrer">
                      Bill #{String(a.billId)} ↗
                    </a>
                  ) : (
                    'Bill #' + a.billId
                  )}
                  <b>{hidden ? '••••' : formatUnits(a.amount, 6)} USDC</b>
                </div>
              ))}
              <button className="df-link" onClick={() => navigate('swipe')}>
                Discover bills <ArrowRight size={16} />
              </button>
            </section>
          </div>
        </div>
      )}
    </>
  )
}
