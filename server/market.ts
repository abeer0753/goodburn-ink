import stocks from '../src/defi/stocks.json'

const periods = new Map([
  ['1D', 15],
  ['1W', 60],
  ['1M', 240],
  ['1Y', 1440],
])
type Candle = [number, number, number, number, number]
const cache = new Map<string, { until: number; data: Candle[] }>()

export async function marketHistory(symbol: string, period: string) {
  const interval = periods.get(period)
  if (!interval || !stocks.some((s) => s.symbol === symbol)) return { status: 400, data: [] }
  const pair = symbol + 'USD'
  const key = pair + interval
  let entry = cache.get(key)
  if (!entry || entry.until < Date.now()) {
    const data = await fetch(
      'https://api.kraken.com/0/public/OHLC?asset_class=tokenized_asset&pair=' +
        pair +
        '&interval=' +
        interval,
      { signal: AbortSignal.timeout(8000) },
    )
      .then(async (response) => {
        if (!response.ok) throw Error()
        const rows = ((await response.json()) as { result?: Record<string, unknown[][]> }).result?.[pair]
        if (!Array.isArray(rows)) return []
        return rows
          .map((row) => row.slice(0, 5).map(Number) as Candle)
          .filter((row) => row.length === 5 && row.every((v) => Number.isFinite(v) && v > 0))
      })
      .catch(() => [])
    entry = { until: Date.now() + 60000, data }
    cache.set(key, entry)
  }
  const data = entry.data
  return { status: data.length ? 200 : 503, data }
}
