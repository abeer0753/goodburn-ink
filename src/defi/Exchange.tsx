import { InkMark } from '../components/InkBrand'
import {useBridgeTracking} from './useBridgeTracking'
import {swapBalanceIssue, swapGasReserve} from './swapLimits'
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
  onFunded,
  initialBuy = true,
  onBuyChange,
}: {
  mode: Market
  stock?: string
  needed?: bigint
  onBusy?: (value: boolean) => void
  onFunded?: (available: bigint) => void
  initialBuy?: boolean
  onBuyChange?: (buy: boolean) => void
}) {
  const { address, connector } = useAccount()
  const { refetch } = useUSDCBalance(address)
  const [other, setOther] = useState(42161)
  const [reverse, setReverse] = useState(mode === 'xstocks' && needed === undefined && initialBuy)
  const [symbol, setSymbol] = useState(mode === 'xstocks' ? stock : mode === 'bridge' ? 'USDC' : 'ETH')
  const embedded = needed !== undefined
  const [entered, setInput] = useState<string>()
  const input =
    entered ?? (mode === 'bridge' && needed && needed > 0n && symbol === 'USDC' ? formatUnits(needed, 6) : '')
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
  const tracking = useBridgeTracking(bridge ? address : undefined)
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
  const gasReserve = (mode === 'swap' || bridge) && valid
    ? swapGasReserve(offer.step.estimate.gasCosts, from)
    : undefined
  const transactionValue = (mode === 'swap' || bridge) && valid
    ? BigInt(offer.step.transactionRequest?.value ?? 0)
    : 0n
  const swapIssue = (mode === 'swap' || bridge) && address && valid && ttl
    ? swapBalanceIssue(amount, balance, gas.data?.value, gasReserve, transactionValue, native)
    : undefined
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
    if (tracking.blocked || busy || !amount || shortage || gasMissing || (swapIssue && gasReserve !== undefined)) return
    const execute = !!address && !!connector && valid && !swapIssue && ttl > 0 && Date.now() - offer.time < 45000
    setBusy(true)
    onBusy?.(true)
    setHash('')
    setNotice(execute ? 'Review the network and amount in your wallet.' : 'Looking for a route…')
    try {
      const sdk = await import('./routes')
      if (!execute) {
        const pair = { from, to, sell, buy, account, amount }
        const stockBuy = equity && reverse
        let result: Offer
        try {
          result = stockBuy ? await sdk.quoteStockBuy(pair) : await sdk.quote(pair)
        } catch (error) {
          setOffer(undefined)
          setNotice(stockBuy && error instanceof Error && error.message.startsWith('Buy paused.')
            ? error.message
            : sdk.quoteFailure(error, pair))
          return
        }
        setOffer(result)
        setTtl(Math.max(0, 45 - Math.floor((Date.now() - result.time) / 1000)))
        setNotice('')
        return
      }
      if (!connector || !address || offer.pair.account !== address) return
      if (mode === 'swap' || bridge) {
        const [freshGas, freshToken] = await Promise.all([gas.refetch(), native ? undefined : token.refetch()])
        const ethBalance = freshGas.isError ? undefined : freshGas.data?.value
        const spendBalance = native ? ethBalance : freshToken?.isError ? undefined : freshToken?.data
        const issue = swapBalanceIssue(amount, spendBalance, ethBalance, gasReserve, transactionValue, native)
        if (issue) {
          setNotice(issue)
          return
        }
      }
      await sdk.runRoute(offer, connector, (route) => {
        const processes = route.steps.flatMap((s) => s.execution?.process ?? [])
        const txs = processes.filter((p) => p.txHash && ['SWAP', 'CROSS_CHAIN'].includes(p.type))
        const tx = txs[txs.length - 1]
        if (bridge) {
          const source = txs.find(p => p.type === 'CROSS_CHAIN' && (p.chainId === undefined || p.chainId === offer.pair.from))
          if (source?.txHash) tracking.record({
            hash: source.txHash, from: offer.pair.from, to: offer.pair.to, tool: offer.step.tool,
          })
        } else if (tx?.txHash) setHash(tx.txHash)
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
      const updated = await refetch()
      if (embedded && !updated.isError && updated.data !== undefined) onFunded?.(updated.data)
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
  const minimum = valid ? BigInt(offer.step.estimate.toAmountMin) : 0n
  const gasMissing = !!address && equity && (gas.data?.value === 0n || (native && amount === balance))
  const gap = valid && needed && minimum < needed ? needed - minimum : 0n
  const adjust = gap && minimum && needed ? (amount * needed + minimum - 1n) / minimum : 0n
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
                  if (reverse === b) return
                  reset()
                  setReverse(b)
                  onBuyChange?.(b)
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
            <span>{reverse && <InkMark avatar />}{label(from)}</span>
            <svg viewBox="0 0 140 28" aria-hidden>
              <path d="M1 14 C55 -15 85 43 139 14" />
              <path d="M1 14 C55 43 85 -15 139 14" />
            </svg>
            <span>{!reverse && <InkMark avatar />}{label(to)}</span>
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
        <div className="fin-side">
          <div className="fin-row">
            <span>
              {embedded
                ? equity
                  ? 'You sell'
                  : bridge
                    ? 'You send'
                    : 'Swap on Ink'
                : 'You pay · ' + label(from)}
            </span>
            {address && balance !== undefined && (
              <button
                type="button"
                disabled={native || balance === 0n}
                onClick={() => {
                  reset()
                  setInput(formatUnits(balance, sell.decimals))
                }}
              >
                {native || !balance ? 'Available ' : 'Max · '}
                {Number(formatUnits(balance, sell.decimals)).toLocaleString('en-US', {
                  maximumFractionDigits: 6,
                })}{' '}
                {embedded && sell.symbol}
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
                  setInput(undefined)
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
        <div className={embedded ? 'fund-receive' : 'fin-side'}>
          <small>{bridge && embedded && <InkMark avatar />}{embedded ? 'To your Ink wallet' : 'You receive · ' + label(to)}</small>
          <div className="fin-row">
            <output>
              {valid ? formatUnits(BigInt(offer.step.estimate.toAmount), buy.decimals) : embedded ? '' : '—'}
            </output>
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
          {(mode === 'swap' || bridge) && gasReserve !== undefined && (
            <div>Network fee reserve {formatUnits(gasReserve, 18)} ETH</div>
          )}
          {equity && reverse && <small>A sell quote was available for the minimum received. Availability can change.</small>}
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
          {gap > 0n && (
            <p role="status">
              You could still need {formatUnits(gap, 6)} USDC after this transfer.
              {adjust > 0n && (
                <button
                  type="button"
                  disabled={busy}
                  className="fund-adjust"
                  onClick={() => {
                    reset()
                    setInput(formatUnits(adjust, sell.decimals))
                  }}
                >
                  Try {formatUnits(adjust, sell.decimals)} {sell.symbol}
                </button>
              )}
            </p>
          )}
        </div>
      )}
      <button className="fin-action" onClick={submit} disabled={tracking.blocked || busy || !amount || shortage || gasMissing || (!!swapIssue && gasReserve !== undefined)}>
        {busy
          ? 'Working…'
          : embedded && !amount
            ? 'Enter amount'
            : !address
              ? 'Preview quote'
              : shortage
                ? 'Insufficient ' + sell.symbol
                : gasMissing
                  ? 'ETH needed on ' + label(from)
                  : swapIssue
                    ? swapIssue
                    : valid && ttl
                    ? 'Confirm ' + (bridge ? 'bridge' : embedded && equity ? 'sale' : 'swap')
                    : valid
                      ? 'Refresh quote'
                      : 'Get quote'}{' '}
        <ArrowUpRight size={17} />
      </button>
      {input && !amount && <small>Enter a positive amount with up to {sell.decimals} decimals.</small>}
      {notice && <p role="status">{notice}</p>}
      {tracking.transfer && (
        <div role="status">
          <p>{tracking.status?.label ?? 'Checking bridge status…'}</p>
          <a href={networks.find(network => network.id === tracking.transfer?.from)?.blockExplorers.default.url + '/tx/' + tracking.transfer.hash}
            target="_blank" rel="noreferrer">Bridge source transaction ↗</a>
        </div>
      )}
      {hash && (
        <a
          href={networks.find((n) => n.id === from)?.blockExplorers.default.url + '/tx/' + hash}
          target="_blank"
          rel="noreferrer"
        >
          Source transaction ↗
        </a>
      )}
      {embedded ? (
        <p className="fund-guide">
          {gasMissing ? 'Keep ETH on ' + label(from) + ' for network fees. ' : ''}
          {bridge ? 'Bridging may take a few minutes. ' : ''}
          LI.FI adds USDC to your wallet. Confirm the bill separately on Ink.
        </p>
      ) : (
        <p>
          Routes by LI.FI · Keep ETH for gas on {label(from)}
          {bridge ? ' and ' + label(to) : ''}. {bridge ? 'Bridges can take several minutes.' : ''}
        </p>
      )}
    </div>
  )
}
