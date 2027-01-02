import { useQuery } from '@tanstack/react-query'
import { stocks } from './assets'
import { stockPause } from './stockTrading'

type Listing = { symbol: string; name: string; address: string; halted: boolean; usd?: number }

export function useStockRegistry(enabled = true) {
  const query = useQuery({
    queryKey: ['ink-xstocks-v2'],
    enabled,
    staleTime: 60000,
    refetchInterval: 90000,
    retry: 1,
    queryFn: async ({signal}) => {
      const response = await fetch('/api/xstocks', {signal,cache:'no-store'})
      if (!response.ok) throw Error('Registry unavailable')
      const {rows} = await response.json() as {rows: Listing[]}
      if (!Array.isArray(rows) || !rows.length) throw Error('Missing registry')
      return rows
    },
  })
  const rows = query.isError ? undefined : query.data
  function listing(symbol: string) {
    const pinned = stocks.find(s=>s.symbol===symbol)
    return rows?.find(r=>r.symbol===symbol && r.address===pinned?.address.toLowerCase())
  }
  function pause(symbol: string) {
    if (!rows) return query.isLoading ? 'Checking Ink registry…' : 'Registry unavailable.'
    const row = listing(symbol)
    if (!row) return 'Ink contract not verified.'
    if (row.halted !== false) return 'Issuer trading halt.'
    return stockPause(symbol)
  }
  return {rows, listing, pause, query}
}
