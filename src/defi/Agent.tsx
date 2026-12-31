import { useEffect, useState, useRef } from 'react'
import { useAccount, usePublicClient } from 'wagmi'
import { formatUnits } from 'viem'
import { CATEGORIES, type Bill, type ActivityItem } from '../types'
import { usePayBill } from '../hooks/useBillActions'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { GOODBURN_ABI, GOODBURN_ADDRESS, txUrl, addressUrl, formatAddress } from '../contract'
import { recordPaidRequest } from '../request-link'
import { plan } from './plan'
import { amountRaw } from './assets'

const localRules = import.meta.env.DEV && !import.meta.env.VITE_AGENT_API_ENABLED
export function Agent({
  bills,
  refresh,
  activity,
}: {
  bills: Bill[]
  refresh: () => void
  activity: ActivityItem[]
}) {
  const { address } = useAccount()
  const recent = activity
    .filter((a) => a.payer.toLowerCase() === address?.toLowerCase() && a.txNote === 'GoodBurn Agent')
    .slice(0, 5)
  const { raw, refetch } = useUSDCBalance(address)
  const rpc = usePublicClient({ chainId: 57073 })
  const pay = usePayBill()
  const [budget, setBudget] = useState('25')
  const [cap, setCap] = useState('10')
  const [reserve, setReserve] = useState('0')
  const [category, setCategory] = useState('All')
  const [urgent, setUrgent] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [note, setNote] = useState('')
  const [working, setWorking] = useState(false)
  const [review, setReview] = useState('')
  const [skip, setSkip] = useState<string[]>([])
  const submission = useRef<{ items: Bill[]; payer: string }>()
  const seen = useRef('')
  const floor = amountRaw(reserve, 6)
  const limit = amountRaw(budget, 6)
  const usable = raw - floor < limit ? raw - floor : limit
  const validReserve = floor > 0n || /^0(\.0{1,6})?$/.test(reserve)
  const selected = plan(
    bills,
    address || '',
    GOODBURN_ADDRESS,
    validReserve ? usable : 0n,
    amountRaw(cap, 6),
    category,
    urgent,
  ).filter((b) => !skip.includes(b.id.toString()))
  const total = selected.reduce((n, b) => n + b.amount - b.funded, 0n)
  const key = [
    address,
    budget,
    cap,
    reserve,
    category,
    urgent,
    ...selected.map((b) => [b.id, b.payoutAddress, b.amount, b.funded, b.deadline].join('/')),
  ].join(':')
  const locked = working || pay.isPending || pay.isConfirming
  useEffect(() => {
    if (!pay.isSuccess || !pay.hash || !submission.current || seen.current === pay.hash) return
    const hash = pay.hash
    seen.current = hash
    const { items, payer } = submission.current
    setWorking(true)
    setNote('Confirmed on Ink. Recording receipts…')
    void Promise.allSettled(
      items.map((b) =>
        recordPaidRequest({
          requestId: b.requestId!,
          paidBy: payer,
          amountUsdc: formatUnits(b.amount - b.funded, 6),
          txHash: hash,
          fullPay: true,
        }),
      ),
    ).then((results) => {
      setNote(
        results.some((r) => r.status === 'rejected')
          ? 'Payment confirmed. Some receipts could not sync. Do not pay again.'
          : 'Batch settled on Ink.',
      )
      setWorking(false)
      setReview('')
      refresh()
      void refetch()
    })
  }, [pay.hash, pay.isSuccess, refresh, refetch])
  async function suggest() {
    setWorking(true)
    setReview('')
    setNote('')
    try {
      if (localRules) throw Error('Local rules')
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
        signal: AbortSignal.timeout(15000),
      })
      if (!res.ok) throw Error()
      const result = await res.json()
      if (!['All', ...CATEGORIES].includes(result.category) || typeof result.urgent !== 'boolean')
        throw Error()
      setCategory(result.category)
      setUrgent(result.urgent)
      setSkip([])
      setNote('AI suggested a category and priority. Review the rules below.')
    } catch {
      const match = CATEGORIES.find((c) => prompt.toLowerCase().includes(c.toLowerCase()))
      const soon = /urgent|soon|deadline|expir|জরুরি/i.test(prompt)
      if (match || soon) {
        setCategory(match || 'All')
        setUrgent(soon)
        setSkip([])
        setNote('AI unavailable. Matched keywords locally. Check category and priority.')
      } else setNote('AI unavailable. You can still set the rules manually.')
    } finally {
      setWorking(false)
    }
  }
  async function settle() {
    if (!address || !rpc || locked || !selected.length || pay.isSuccess) return
    if (review !== key) {
      setReview(key)
      setNote('Review each recipient and the total. The wallet may ask for USDC approval first.')
      return
    }
    setWorking(true)
    setNote('Checking live bill balances…')
    try {
      const balance = await refetch()
      if (balance.isError || (balance.data ?? 0n) < total + floor) throw Error('USDC balance changed.')
      await Promise.all(
        selected.map(async (b) => {
          const live = (await rpc.readContract({
            address: GOODBURN_ADDRESS,
            abi: GOODBURN_ABI,
            functionName: 'getBill',
            args: [b.id],
          })) as Pick<Bill, 'amount' | 'funded' | 'deadline' | 'payoutAddress' | 'requester'> & {
            status: number
          }
          if (
            live.status !== 0 ||
            live.deadline <= BigInt(Math.floor(Date.now() / 1000)) ||
            live.amount !== b.amount ||
            live.funded !== b.funded ||
            live.requester.toLowerCase() !== b.requester.toLowerCase() ||
            live.payoutAddress.toLowerCase() !== b.payoutAddress.toLowerCase()
          )
            throw Error('Bill changed.')
        }),
      )
      submission.current = { items: selected, payer: address }
      await pay.payBatch(
        selected.map((b) => ({ billId: b.id, remainingRaw: b.amount - b.funded })),
        'GoodBurn Agent',
      )
      setNote('Submitted. Waiting for the Ink receipt…')
    } catch {
      setReview('')
      setNote('Could not submit. Check your wallet, balance and bill status.')
      refresh()
    } finally {
      setWorking(false)
    }
  }
  return (
    <div className="fin-grid df-agent">
      <section className="fin-card">
        <svg className="df-orb" viewBox="-50 -50 100 100" aria-hidden>
          {Array.from({ length: 24 }, (_, i) => (
            <ellipse
              key={i}
              rx={14 + i}
              ry={42}
              transform={'rotate(' + i * 7 + ')'}
              stroke="currentColor"
              strokeWidth="1.1"
              fill="none"
            />
          ))}
        </svg>
        <h2>Billionaire Agent</h2>
        <p>Build one batch of verified direct payments. Only you can sign it.</p>
        <fieldset disabled={locked}>
          <label>
            Giving preferences
            <input
              className="fin-search"
              maxLength={180}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Prioritize rent due soon"
            />
          </label>
          <div className="df-tabs">
            {['Medical', 'Education', 'Due soon'].map((text) => (
              <button
                key={text}
                aria-pressed={prompt === text}
                onClick={() => {
                  setPrompt(text)
                  setCategory(text === 'Due soon' ? 'All' : text)
                  setUrgent(text === 'Due soon')
                  setSkip([])
                  setReview('')
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <button className="fin-secondary" disabled={!prompt.trim()} onClick={suggest}>
            {localRules ? 'Match preferences' : 'Suggest rules with AI'}
          </button>
          <p>
            {localRules
              ? 'Local preview uses category and deadline keywords.'
              : 'Only this text goes to Workers AI. Leave out personal details.'}
          </p>
          {(
            [
              ['Batch budget', budget, setBudget],
              ['Per bill', cap, setCap],
              ['Keep in wallet', reserve, setReserve],
            ] as const
          ).map(([name, value, set]) => (
            <label className="fin-row" key={name}>
              {name} · USDC
              <input inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} />
            </label>
          ))}
          <label className="fin-row">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {['All', ...CATEGORIES].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="fin-row">
            Priority
            <select value={urgent ? 'due' : 'small'} onChange={(e) => setUrgent(e.target.value === 'due')}>
              <option value="small">Smallest first</option>
              <option value="due">Due soonest</option>
            </select>
          </label>
        </fieldset>
      </section>
      <section className="fin-card">
        <small>Batch total · Wallet approval required</small>
        <h2>{formatUnits(total, 6)} USDC</h2>
        <p>{selected.length} / 20 bills · Excludes self-payments and expired requests.</p>
        {address && (
          <p>
            Wallet {formatAddress(address)} · {formatUnits(raw, 6)} USDC
          </p>
        )}
        {(!validReserve || !limit || !amountRaw(cap, 6)) && (
          <p>Enter valid limits with up to six decimal places.</p>
        )}
        {address && !selected.length && (
          <p>
            {usable <= 0n
              ? 'No spendable USDC after reserve.'
              : 'No verified bills match this budget and category.'}
          </p>
        )}
        {!pay.isSuccess &&
          selected.map((b) => (
            <div key={String(b.id)} className="fin-review">
              <b>
                #{String(b.id)} {b.title}
              </b>
              <div className="fin-row">
                <a href={addressUrl(b.payoutAddress)} target="_blank" rel="noreferrer">
                  {formatAddress(b.payoutAddress)} ↗
                </a>
                <strong>{formatUnits(b.amount - b.funded, 6)} USDC</strong>
                <button disabled={locked} onClick={() => setSkip([...skip, String(b.id)])}>
                  Skip
                </button>
              </div>
            </div>
          ))}
        {!!skip.length && (
          <button disabled={locked} onClick={() => setSkip([])}>
            Restore skipped bills
          </button>
        )}
        {address ? (
          !pay.isSuccess && (
            <button className="fin-action" disabled={!selected.length || locked} onClick={settle}>
              {locked
                ? 'Working…'
                : review === key
                  ? 'Confirm ' + formatUnits(total, 6) + ' USDC'
                  : 'Review batch'}
            </button>
          )
        ) : (
          <p>Connect your wallet at the top right to review a batch.</p>
        )}
        <p role="status">{pay.error ? 'Transaction unsuccessful. Check your wallet.' : note}</p>
        {pay.hash && (
          <a href={txUrl(pay.hash)} target="_blank" rel="noreferrer">
            View transaction ↗
          </a>
        )}
        {address && (
          <details className="df-pay">
            <summary>Agent payment history</summary>
            {!recent.length && <p>No recent payments marked GoodBurn Agent.</p>}
            {recent.map((a, i) => (
              <div className="fin-row" key={i}>
                {a.txHash ? (
                  <a href={txUrl(a.txHash)} target="_blank" rel="noreferrer">
                    Bill #{String(a.billId)} ↗
                  </a>
                ) : (
                  'Bill #' + a.billId
                )}
                <span>{formatUnits(a.amount, 6)} USDC</span>
              </div>
            ))}
          </details>
        )}
      </section>
    </div>
  )
}
