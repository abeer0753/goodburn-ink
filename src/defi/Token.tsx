import { useState } from 'react'
export function Token({ symbol }: { symbol: string }) {
  const [failed, setFailed] = useState('')
  if (['BNB','AVAX','POL'].includes(symbol)) return <span className="df-monogram">{symbol[0]}</span>
  if (symbol === 'ETH')
    return (
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="16" fill="#627eea" />
        <path fill="white" d="M16 4 9 16l7 4 7-4zM9 17.5 16 28l7-10.5-7 4z" />
        <path fill="#6773aa" opacity=".6" d="M16 4v16l7-4zM16 21.5V28l7-10.5z" />
      </svg>
    )
  if (symbol === 'USDC')
    return (
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="16" fill="#2775ca" />
        <path
          fill="none"
          stroke="white"
          strokeWidth="1.7"
          strokeLinecap="round"
          d="M12 6a10.8 10.8 0 0 0 0 20M20 6a10.8 10.8 0 0 1 0 20M19.5 13q-.5-2.5-3.5-2.5c-5 0-5 5 0 5.5s5 5.5 0 5.5q-3.5 0-4-3M16 9v1.5m0 11V23"
        />
      </svg>
    )
  return failed === symbol ? (
    <span className="df-monogram">{symbol[0]}</span>
  ) : (
    <img
      width="32"
      height="32"
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(symbol)}
      src={'https://xstocks-metadata.backed.fi/logos/tokens/' + symbol + '.png'}
    />
  )
}
