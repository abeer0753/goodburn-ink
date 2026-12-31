import { useEffect, useState, useRef } from 'react'
import { useAccount, useBalance, useReadContract } from 'wagmi'
import { erc20Abi, formatUnits } from 'viem'
import { ArrowDownUp, ArrowUpRight, ChevronDown, X } from 'lucide-react'
import { asset, amountRaw, networks, stocks, type Market } from './assets'
import type { Offer } from './routes'
import { addressUrl, formatAddress } from '../contract'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import './finance.css'
import { Token } from './Token'

export function Exchange({
  mode,
  stock = stocks[0].symbol,
  needed,
  onBusy,
}: {
  mode: Market
  stock?: string
  needed?: bigint
  onBusy?: (value: boolean) => void
}) {
  const { address, connector } = useAccount()
  const { refetch } = useUSDCBalance(address)
  const [other, setOther] = useState(42161)
  const [reverse, setReverse] = useState(mode === 'xstocks' && needed === undefined)
  const [symbol, setSymbol] = useState(mode === 'xstocks' ? stock : mode === 'bridge' ? 'USDC' : 'ETH')
  const [input, setInput] = useState('')
  const picker = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const choices = ['ETH', 'USDC'].filter((t) =>
    (t === 'ETH' ? 'ETH Ether Ethereum' : 'USDC USD Coin')
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  )
  const canPick = mode === 'swap' && needed === undefined
  const [offer, setOffer] = useState<Offer>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [hash, setHash] = useState('')
  const [ttl, setTtl] = useState(0)
  const bridge = mode === 'bridge'
  const equity = mode === 'xstocks'
  const from = bridge && !reverse ? other : 57073
  const to = bridge && reverse ? other : 57073
  const sell = asset(reverse ? 'USDC' : symbol, from)
  const buy = asset(reverse ? symbol : 'USDC', to)
  const amount = amountRaw(input, sell.decimals)
  const native = sell.symbol === 'ETH'
  const gas = useBalance({ address, chainId: from, query: { enabled: !!address, refetchInterval: 15000 } })
  const token = useReadContract({
    address: sell.address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    chainId: from,
    args: address ? [address] : undefined,
    query: { enabled: !!address && !native, refetchInterval: 15000 },
  })
  const balance = native ? gas.data?.value : token.data
  const shortage = balance !== undefined && amount > balance
  const label = (id: number) => networks.find((n) => n.id === id)?.name
  // Anonymous quotes are indicative only. Connecting invalidates them.
  const account = address ?? '0x0000000000000000000000000000000000000001'
  const valid =
    offer &&
    offer.pair.account === account &&
    offer.pair.amount === amount &&
    offer.pair.from === from &&
    offer.pair.to === to &&
    offer.pair.buy.address === buy.address &&
    offer.pair.sell.address === sell.address
  const reset = () => {
    setOffer(undefined)
    setNotice('')
    setHash('')
  }
  useEffect(() => {
    if (!offer) return
    const timer = setInterval(
      () => setTtl(Math.max(0, 45 - Math.floor((Date.now() - offer.time) / 1000))),
      1000,
    )
    return () => clearInterval(timer)
  }, [offer])
  async function submit() {
    if (busy || !amount) return
    const execute = !!address && !!connector && valid && ttl > 0
    setBusy(true)
    onBusy?.(true)
    setHash('')
    setNotice(execute ? 'Review the network and amount in your wallet.' : 'Looking for a route…')
    try {
      const sdk = await import('./routes')
      if (!execute) {
        const result = await sdk.quote({ from, to, sell, buy, account, amount })
        setOffer(result)
        setTtl(45)
        setNotice('')
        return
      }
      if (!connector || !address || offer.pair.account !== address) return
      await sdk.runRoute(offer, connector, (route) => {
        const processes = route.steps.flatMap((s) => s.execution?.process ?? [])
        const txs = processes.filter((p) => p.txHash && ['SWAP', 'CROSS_CHAIN'].includes(p.type))
        const tx = txs[txs.length - 1]
        if (tx?.txHash) setHash(tx.txHash)
        const last = processes[processes.length - 1]
        if (last) setNotice(last.type.replace(/_/g, ' ') + ' · ' + last.status.replace(/_/g, ' '))
      })
      setNotice(
        needed !== undefined
          ? 'Transfer complete. Check your USDC balance, then confirm the bill separately.'
          : 'Transfer complete. Your wallet balance will refresh.',
      )
      setOffer(undefined)
      setInput('')
      void refetch()
      void gas.refetch()
      if (!native) void token.refetch()
    } catch (err) {
      setOffer(undefined)
      setNotice(
        execute
          ? (err instanceof Error ? err.message.slice(0, 160) : 'Transfer interrupted.') +
              ' Check wallet activity before retrying.'
          : 'No quote available. Try a different amount or route.',
      )
    } finally {
      setBusy(false)
      onBusy?.(false)
    }
  }
  const cost = offer?.step.estimate.gasCosts?.reduce((sum, g) => sum + Number(g.amountUSD || 0), 0)
  return (
    <div className="fin-trade">
      <fieldset disabled={busy}>
        {equity && needed === undefined && (
          <div className="df-tabs">
            {[true, false].map((b) => (
              <button
                key={String(b)}
                aria-pressed={reverse === b}
                onClick={() => {
                  reset()
                  setReverse(b)
                  setInput('')
                }}
              >
                {b ? 'Buy' : 'Sell'} {symbol}
              </button>
            ))}
          </div>
        )}
        {bridge && (
          <label className="fin-row">
            {reverse ? 'To' : 'From'}
            <select
              value={other}
              onChange={(e) => {
                reset()
                setOther(+e.target.value)
              }}
            >
              {networks.slice(1).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {bridge && needed === undefined && (
          <div className="df-route" data-busy={busy}>
            {label(from)}
            <svg viewBox="0 0 140 28" aria-hidden>
              <path d="M1 14 C55 -15 85 43 139 14" />
              <path d="M1 14 C55 43 85 -15 139 14" />
            </svg>
            {label(to)}
          </div>
        )}
        {equity && needed !== undefined && (
          <label className="fin-row">
            xStock
            <select
              value={symbol}
              onChange={(e) => {
                reset()
                setInput('')
                setSymbol(e.target.value)
              }}
            >
              {stocks.map((s) => (
                <option key={s.address}>{s.symbol}</option>
              ))}
            </select>
          </label>
        )}
        {needed !== undefined && needed > 0n && <p>Still needed · {formatUnits(needed, 6)} USDC on Ink</p>}
        <div className="fin-side">
          <div className="fin-row">
            <span>You pay · {label(from)}</span>
            {address && balance !== undefined && (
              <button
                type="button"
                disabled={native}
                onClick={() => {
                  reset()
                  setInput(formatUnits(balance, sell.decimals))
                }}
              >
                {native ? 'Balance ' : 'Max · '}
                {Number(formatUnits(balance, sell.decimals)).toLocaleString('en-US', {
                  maximumFractionDigits: 6,
                })}
              </button>
            )}
          </div>
          <div className="fin-row">
            <input
              aria-label="Amount to send"
              inputMode="decimal"
              placeholder="0.00"
              value={input}
              onChange={(e) => {
                reset()
                setInput(e.target.value)
              }}
            />
            {bridge && !reverse ? (
              <select
                aria-label="Send token"
                value={symbol}
                onChange={(e) => {
                  reset()
                  setInput('')
                  setSymbol(e.target.value)
                }}
              >
                <option>USDC</option>
                <option>ETH</option>
              </select>
            ) : canPick ? (
              <button
                aria-label="Choose pay token"
                onClick={() => {
                  setSearch('')
                  picker.current?.showModal()
                }}
              >
                <strong>
                  <Token symbol={sell.symbol} />
                  {sell.symbol}
                  <ChevronDown size={14} />
                </strong>
              </button>
            ) : (
              <strong>
                <Token symbol={sell.symbol} />
                {sell.symbol}
              </strong>
            )}
          </div>
        </div>
        {needed === undefined && !equity && (
          <button
            className="fin-flip"
            aria-label="Reverse direction"
            onClick={() => {
              reset()
              setInput('')
              setReverse(!reverse)
            }}
          >
            <ArrowDownUp size={17} />
          </button>
        )}
        <div className="fin-side">
          <small>You receive · {label(to)}</small>
          <div className="fin-row">
            <output>{valid ? formatUnits(BigInt(offer.step.estimate.toAmount), buy.decimals) : '—'}</output>
            <strong>
              <Token symbol={buy.symbol} />
              {buy.symbol}
            </strong>
          </div>
        </div>
      </fieldset>
      {canPick && (
        <dialog className="df-picker" ref={picker} aria-label="Choose pay token">
          <div className="fin-row">
            <h2>Pay with</h2>
            <button className="df-icon" aria-label="Close" onClick={() => picker.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <input
            className="fin-search"
            type="search"
            aria-label="Search tokens"
            placeholder="Search tokens"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {choices.map((t) => (
            <button
              className="df-asset"
              key={t}
              onClick={() => {
                if (t !== sell.symbol) {
                  reset()
                  setReverse(t === 'USDC')
                  setInput('')
                }
                picker.current?.close()
              }}
            >
              <span className="df-name">
                <Token symbol={t} />
                {t}
              </span>
              <small>{t === 'ETH' ? 'Ether' : 'USD Coin'}</small>
            </button>
          ))}
          {!choices.length && <p>No matching Ink tokens.</p>}
        </dialog>
      )}
      {equity && (
        <p>
          <a href={addressUrl(asset(symbol, 57073).address)} target="_blank" rel="noreferrer">
            {symbol} contract ↗
          </a>{' '}
          · Tokenized tracker certificate.{' '}
          <a href="https://docs.xstocks.fi/docs/product-legal-overview" target="_blank" rel="noreferrer">
            Eligibility and risks ↗
          </a>
        </p>
      )}
      {valid && (
        <div className="fin-info">
          <b>
            1 {sell.symbol} ≈{' '}
            {(
              Number(formatUnits(BigInt(offer.step.estimate.toAmount), buy.decimals)) / Number(input)
            ).toLocaleString('en-US', { maximumSignificantDigits: 7 })}{' '}
            {buy.symbol}
          </b>
          {Number(offer.step.estimate.fromAmountUSD) > 0 && Number(offer.step.estimate.toAmountUSD) > 0 && (
            <div>
              Estimated USD change incl. route costs{' '}
              {(
                (Number(offer.step.estimate.toAmountUSD) / Number(offer.step.estimate.fromAmountUSD) - 1) *
                100
              ).toFixed(2)}
              %
            </div>
          )}
          <div className="fin-row">
            Via {offer.step.toolDetails.name}
            <span>{ttl}s left</span>
          </div>
          <div>
            Minimum {formatUnits(BigInt(offer.step.estimate.toAmountMin), buy.decimals)} {buy.symbol}
          </div>
          <div>
            Slippage 0.5% · Gas {cost ? '~$' + cost.toFixed(3) : 'shown in wallet'}
            {offer.step.estimate.executionDuration > 0 &&
              ' · ~' + Math.ceil(offer.step.estimate.executionDuration) + 's'}
          </div>
          {offer.step.estimate.feeCosts?.map((f, i) => (
            <div key={i}>
              {f.name} · {formatUnits(BigInt(f.amount), f.token.decimals)} {f.token.symbol}
            </div>
          ))}
          <div>
            {address
              ? 'Recipient ' + formatAddress(offer.pair.account) + ' on ' + label(to)
              : 'Preview only · Connect for a wallet-specific quote.'}
          </div>
          {needed !== undefined && BigInt(offer.step.estimate.toAmountMin) < needed && (
            <p>Minimum output may leave a USDC shortfall.</p>
          )}
        </div>
      )}
      <button
        className="fin-action"
        onClick={submit}
        disabled={busy || !amount || shortage || gas.data?.value === 0n || (native && amount === balance)}
      >
        {busy
          ? 'Working…'
          : !address
            ? 'Preview quote'
            : shortage
              ? 'Insufficient ' + sell.symbol
              : gas.data?.value === 0n || (native && amount === balance)
                ? 'Keep ETH for gas'
                : valid && ttl
                  ? 'Confirm ' + (bridge ? 'bridge' : 'swap')
                  : 'Get quote'}{' '}
        <ArrowUpRight size={17} />
      </button>
      {input && !amount && <small>Enter a positive amount with up to {sell.decimals} decimals.</small>}
      {notice && <p role="status">{notice}</p>}
      {hash && (
        <a
          href={networks.find((n) => n.id === from)?.blockExplorers.default.url + '/tx/' + hash}
          target="_blank"
          rel="noreferrer"
        >
          Source transaction ↗
        </a>
      )}
      <p>
        Routes by LI.FI · Keep ETH for gas on {label(from)}
        {bridge ? ' and ' + label(to) : ''}. {bridge ? 'Bridges can take several minutes.' : ''}
      </p>
    </div>
  )
}
