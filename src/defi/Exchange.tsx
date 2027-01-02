import { SwapSummary } from './SwapSummary'
import { BridgeNetwork } from './BridgeNetwork'
import { useStockRegistry } from './useStockRegistry'
import { InkMark } from '../components/InkBrand'
import {useBridgeTracking} from './useBridgeTracking'
import {swapBalanceIssue, swapGasReserve} from './swapLimits'
import { useEffect, useState, useRef } from 'react'
import { useAccount, useBalance, useReadContract } from 'wagmi'
import { erc20Abi, formatUnits } from 'viem'
import { ArrowLeftRight, ArrowDownUp, ArrowUpRight, ChevronDown, X } from 'lucide-react'
import { asset, amountRaw, networks, stocks, type Market } from './assets'
import { bridgeQuote, bridgeSymbols, chainLabel, gasSymbol, type BridgeOffer as Offer } from './bridge'
import { sendCircle } from './cctp'
import { zeroAddress } from 'viem'
import { addressUrl, formatAddress } from '../contract'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import './finance.css'
import { Token } from './Token'

function quoteSecondsLeft(time: number) {
  return Math.max(0, 45 - Math.floor((Date.now() - time) / 1000))
}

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
  const registry = useStockRegistry(equity)
  const pause = equity && registry.pause(symbol)
  const from = bridge && !reverse ? other : 57073
  const to = bridge && reverse ? other : 57073
  const sell = asset(reverse ? 'USDC' : symbol, from)
  const buy = asset(reverse ? symbol : 'USDC', to)
  const amount = amountRaw(input, sell.decimals)
  const native = sell.address === zeroAddress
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
  const label = chainLabel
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
    ? "circle" in offer ? offer.reserve : swapGasReserve(offer.step.estimate.gasCosts, from)
    : undefined
  const transactionValue = (mode === 'swap' || bridge) && valid
    ? (from === 5042 ? amount * 10n ** 12n : 0n) +
      ('circle' in offer ? 0n : BigInt(offer.step.transactionRequest?.value ?? 0))
    : 0n
  const balanceIssue = (spend:bigint|undefined, gasBalance:bigint|undefined) =>
    swapBalanceIssue(amount, spend, gasBalance, gasReserve, transactionValue, native)?.replace('ETH',gasSymbol(from))
  const swapIssue = (mode === 'swap' || bridge) && address && valid && ttl
    ? balanceIssue(balance,gas.data?.value)
    : undefined
  const reset = () => {
    setOffer(undefined)
    setNotice('')
    setHash('')
  }
  useEffect(() => {
    if (!offer) return
    const timer = setInterval(
      () => setTtl(quoteSecondsLeft(offer.time)),
      1000,
    )
    return () => clearInterval(timer)
  }, [offer])
  async function submit() {
    if (pause || tracking.blocked || busy || !amount || shortage || gasMissing || (swapIssue && gasReserve !== undefined)) return
    const execute = !!address && !!connector && valid && !swapIssue && ttl > 0 && quoteSecondsLeft(offer.time) > 0
    setBusy(true)
    onBusy?.(true)
    setHash('')
    setNotice(execute ? 'Review the network and amount in your wallet.' : 'Looking for a route…')
    try {

      if (!execute) {
        const pair = { from, to, sell, buy, account, amount }
        let result: Offer
        try {
          if (bridge) {
            result = await bridgeQuote(pair, async p => (await import('./routes')).quote(p))
          } else {
            const sdk = await import('./routes')
            result = equity ? await sdk.quoteStock(pair) : await sdk.quote(pair)
          }
        } catch (error) {
          setOffer(undefined)
          const sdk = await import('./routes')
          setNotice(bridge && error instanceof Error && /^(Bridge costs|Cannot verify a fair)/.test(error.message) ? error.message : equity && error instanceof Error && error.message.startsWith('Trading paused.')
            ? error.message
            : sdk.quoteFailure(error, pair))
          return
        }
        setOffer(result)
        setTtl(quoteSecondsLeft(result.time))
        setNotice('')
        return
      }
      if (!connector || !address || offer.pair.account !== address) return
      if (mode === 'swap' || bridge) {
        const [freshGas, freshToken] = await Promise.all([gas.refetch(), native ? undefined : token.refetch()])
        const ethBalance = freshGas.isError ? undefined : freshGas.data?.value
        const spendBalance = native ? ethBalance : freshToken?.isError ? undefined : freshToken?.data
        const issue = balanceIssue(spendBalance,ethBalance)
        if (issue) {
          setNotice(issue)
          return
        }
      }
      if ('circle' in offer) {
        const tx = await sendCircle(offer,connector,setNotice)
        tracking.record({hash:tx,from,to,tool:'circle-forward'})
        reset()
        setInput('')
        return
      }
      const sdk = await import('./routes')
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
  const cost = offer && !("circle" in offer) && offer.step.estimate.gasCosts?.reduce((sum, g) => sum + Number(g.amountUSD || 0), 0)
  const minimum = valid ? BigInt(offer.step.estimate.toAmountMin) : 0n
  const fundedCallback = useRef(onFunded)
  useEffect(() => { fundedCallback.current = onFunded }, [onFunded])
  const destination = tracking.transfer?.to
  const delivered = tracking.status?.label === 'USDC delivered by Circle.' && tracking.transfer?.tool==='circle-forward'
  useEffect(()=>{
    if (!delivered || !embedded || !address || destination!==57073) return
    let current=true
    void refetch().then(result=>{
      if(current && !result.isError && result.data!==undefined) fundedCallback.current?.(result.data)
    })
    return ()=>{current=false}
  },[delivered,embedded,address,tracking.transfer?.hash,destination,refetch])
  const gasMissing = !!address && equity && (gas.data?.value === 0n || (native && amount === balance))
  const gap = valid && needed && minimum < needed ? needed - minimum : 0n
  const adjust = gap && minimum && needed ? (amount * needed + minimum - 1n) / minimum : 0n
  return (
    <div className={bridge ? "fin-trade ink-bridge" : "fin-trade"}>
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
          <div className="bridge-path">
            <BridgeNetwork id={other} reverse={reverse} choose={next=>{
              reset()
              setOther(next)
              setSymbol(bridgeSymbols(next)[0])
              setInput(undefined)
            }}/>
            {embedded ? <span aria-hidden>→</span> : (
              <button type="button" aria-label="Reverse direction" onClick={()=>{
                reset()
                setInput('')
                setReverse(!reverse)
              }}><ArrowLeftRight size={17}/></button>
            )}
            <div style={{order:reverse?0:2}}>
              <small>{reverse?'From':'To'}</small>
              <strong><InkMark avatar />Ink</strong>
            </div>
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
                <option key={s.address} value={s.symbol} disabled={!!registry.pause(s.symbol)}>
                  {s.symbol}{registry.pause(s.symbol) ? ' · Paused' : ''}
                </option>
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
                : bridge ? 'You send' : 'You pay · ' + label(from)}
            </span>
            {address && balance !== undefined && (
              <button
                type="button"
                disabled={native || from===5042 || balance === 0n}
                onClick={() => {
                  reset()
                  setInput(formatUnits(balance, sell.decimals))
                }}
              >
                {native || from===5042 || !balance ? 'Available ' : 'Max · '}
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
            {bridge && !reverse && bridgeSymbols(other).length>1 ? (
              <select
                aria-label="Send token"
                value={symbol}
                onChange={(e) => {
                  reset()
                  setInput(undefined)
                  setSymbol(e.target.value)
                }}
              >
                {bridgeSymbols(other).map(t=><option key={t}>{t}</option>)}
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
        {needed === undefined && !equity && !bridge && (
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
          <small>{bridge?'Minimum received':embedded ? 'To your Ink wallet' : 'You receive · ' + label(to)}</small>
          <div className="fin-row">
            <output>
              {valid ? formatUnits(bridge ? minimum : BigInt(offer.step.estimate.toAmount), buy.decimals) : embedded ? '' : '—'}
            </output>
            {bridge && reverse && bridgeSymbols(other).length>1 ? (
              <select aria-label="Receive token" value={symbol} onChange={e=>{reset();setSymbol(e.target.value)}}>
                {bridgeSymbols(other).map(t=><option key={t}>{t}</option>)}
              </select>
            ) : <strong>
              <Token symbol={buy.symbol} />
              {buy.symbol}
            </strong>}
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
          · Tokenized tracker certificate. Unavailable to US persons, in the US or in prohibited jurisdictions.{' '}
          <a href="https://docs.xstocks.fi/docs/product-legal-overview" target="_blank" rel="noreferrer">
            Eligibility and risks ↗
          </a>
        </p>
      )}
      {valid && (
        <div className="fin-info">
          {bridge && <div className="fin-row">
            <b>{'circle' in offer ? 'Circle CCTP · Standard' : 'LI.FI · '+offer.step.toolDetails.name}</b>
            <small>{ttl ? ttl+'s' : 'Expired'}</small>
          </div>}
          {bridge && 'circle' in offer && <div className="fin-row">
            <span>Max forwarding fee</span><span>{formatUnits(offer.fee,6)} USDC</span>
          </div>}
          {bridge && !('circle' in offer) && <div>{sell.symbol==='USDC' && buy.symbol==='USDC' ? 'Fallback route · ' : ''}Slippage 0.5%{offer.step.estimate.executionDuration>0?' · ~'+Math.ceil(offer.step.estimate.executionDuration)+'s':''}</div>}
          {bridge && gasReserve!==undefined && <small>Reserve ~{Number(formatUnits(gasReserve,18)).toPrecision(3)} {gasSymbol(from)} for gas</small>}
          {mode === 'swap' && !('circle' in offer) && <SwapSummary offer={offer} ttl={ttl} reserve={gasReserve} />}
          {equity && !('circle' in offer) && <>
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
          </>}
          <small>
            {address
              ? 'Recipient ' + formatAddress(offer.pair.account) + ' on ' + label(to)
              : bridge ? 'Preview only · Connect to continue.' : 'Preview only · Connect for a wallet-specific quote.'}
          </small>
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
      <button className="fin-action" onClick={submit} disabled={!!pause || tracking.blocked || busy || !amount || shortage || gasMissing || (!!swapIssue && gasReserve !== undefined)}>
        {tracking.blocked ? 'Transfer pending' : pause ? registry.query.isLoading ? 'Checking registry…' : 'Trading paused' : busy
          ? 'Working…'
          : embedded && !amount
            ? 'Enter amount'
            : !address
              ? valid && ttl ? 'Refresh preview' : 'Preview quote'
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
      {pause && <p role="status">{pause}</p>}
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
          {bridge ? 'Keep '+gasSymbol(from)+' for gas and ETH for payment on Ink. ' : ''}
          Confirm the bill separately after funding.
        </p>
      ) : (
        <p>
          {bridge ? valid && 'circle' in offer ? 'Circle delivers USDC after source finality.' :
            'Keep '+gasSymbol(from)+' for gas on '+label(from)+'.' : 'Routes by LI.FI · Keep ETH for gas on Ink.'}
        </p>
      )}
    </div>
  )
}
