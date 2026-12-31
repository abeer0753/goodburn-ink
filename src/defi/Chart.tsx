import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChartCandlestick, ChartLine } from 'lucide-react'

export const dollars = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export type Point = [number, number, number, number, number]
const days = { '1D': 1, '1W': 7, '1M': 30, '1Y': 365 }
const dateLabel = (t: number, short: boolean) =>
  new Date(t * 1000).toLocaleString(
    [],
    short ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' },
  )

export function Chart({ symbol, samples }: { symbol?: string; samples?: Point[] }) {
  const [period, setPeriod] = useState<keyof typeof days>('1D')
  const [candles, setCandles] = useState(false)
  const [hover, setHover] = useState<number>()
  const query = useQuery({
    queryKey: ['market', symbol, period],
    enabled: !!symbol,
    staleTime: 60000,
    refetchInterval: 120000,
    retry: 1,
    queryFn: async ({ signal }): Promise<Point[]> => {
      const r = await fetch('/api/market?symbol=' + encodeURIComponent(symbol!) + '&period=' + period, {
        signal,
      })
      if (!r.ok) throw Error()
      return r.json()
    },
  })
  const points = (samples ?? query.data ?? []).filter((p) => p[0] >= Date.now() / 1000 - days[period] * 86400)
  const high = Math.max(...points.map((p) => (candles ? p[2] : p[4])))
  const low = Math.min(...points.map((p) => (candles ? p[3] : p[4])))
  const y = (v: number) => (high === low ? 80 : 150 - (140 * (v - low)) / (high - low))
  const x = (i: number) => ((i + 0.5) * 600) / points.length
  const index = Math.min(hover ?? points.length - 1, points.length - 1)
  const focus = points[index]
  const delta = focus && points[0][1] > 0 ? 100 * (focus[4] / points[0][1] - 1) : undefined
  return (
    <div className="df-chart">
      <div className="fin-row">
        <div className="df-tabs">
          {(Object.keys(days) as (keyof typeof days)[]).map((p) => (
            <button
              key={p}
              aria-pressed={period === p}
              onClick={() => {
                setHover(undefined)
                setPeriod(p)
              }}
            >
              {p}
            </button>
          ))}
        </div>
        {symbol && (
          <button
            className="df-icon"
            aria-label={candles ? 'Line chart' : 'Candlestick chart'}
            onClick={() => setCandles(!candles)}
          >
            {candles ? <ChartLine size={18} /> : <ChartCandlestick size={18} />}
          </button>
        )}
      </div>
      {points.length > 1 ? (
        <>
          <div className="fin-row">
            <b>
              {dollars(focus[4])}{' '}
              {delta !== undefined && (
                <span style={{ color: delta < 0 ? 'var(--loss)' : 'var(--gain)' }}>
                  {delta > 0 ? '+' : ''}
                  {delta.toFixed(2)}%
                </span>
              )}
            </b>
            <small>{new Date(focus[0] * 1000).toLocaleString()}</small>
          </div>
          <div className="df-plot">
            <svg
              viewBox="0 0 600 160"
              preserveAspectRatio="none"
              role="img"
              aria-label={(symbol ?? 'Portfolio') + ' USD history'}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect()
                setHover(Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * points.length)))
              }}
              onPointerLeave={() => setHover(undefined)}
            >
              {[10, 80, 150].map((v) => (
                <path key={v} d={'M0 ' + v + ' H600'} stroke="var(--line)" />
              ))}
              {candles ? (
                points.map(([t, o, h, l, c], i) => (
                  <g key={t} stroke={c >= o ? 'var(--gain)' : 'var(--loss)'}>
                    <path d={'M' + x(i) + ' ' + y(h) + 'V' + y(l)} />
                    <path
                      d={'M' + x(i) + ' ' + y(o) + 'V' + (o === c ? y(c) + 1 : y(c))}
                      strokeWidth={400 / points.length}
                    />
                  </g>
                ))
              ) : (
                <polyline
                  points={points.map((p, i) => x(i) + ',' + y(p[4])).join(' ')}
                  stroke="var(--accent-ink)"
                  strokeWidth="2"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {hover !== undefined && (
                <path d={'M' + x(index) + ' 0V160'} stroke="currentColor" strokeDasharray="3 4" />
              )}
            </svg>
            <small>
              <span>{dollars(high)}</span>
              {high !== low && <span>{dollars(low)}</span>}
            </small>
          </div>
          <div className="fin-row">
            <small>
              {dateLabel(points[0][0], false)} {period === '1D' && dateLabel(points[0][0], true)}
            </small>
            <small>{dateLabel(points[points.length - 1][0], period === '1D')}</small>
          </div>
        </>
      ) : (
        <p role="status">
          {!symbol
            ? 'History starts with your second balance reading in this tab.'
            : query.isFetching
              ? 'Loading price history…'
              : 'No recent prices available for this period.'}
        </p>
      )}
      <small>
        {symbol ? 'Kraken · ' + symbol + '/USD · Indicative only' : 'Balance readings from this tab only'}
      </small>
    </div>
  )
}
