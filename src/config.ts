import { createConfig, http, fallback } from 'wagmi'
import { ink as inkChain, mainnet, optimism, arbitrum, polygon, avalanche, base, arc, bsc } from 'wagmi/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'

export const ink = {
  ...inkChain,
  rpcUrls: { default: { http: ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'] } },
  blockExplorers: { default: { name: 'Ink Explorer', url: 'https://explorer.inkonchain.com' } },
} as const
export const INK_MAINNET_CHAIN_ID = ink.id
const chains = [ink, mainnet, optimism, arbitrum, polygon, avalanche, base, arc, bsc] as const // Bridge endpoints. Bill settlement stays on Ink.
for (const chain of chains) registerChain(chain.id, chain.rpcUrls.default.http[0])
export const config = createConfig({
  chains,
  connectors: [injected()],
  transports: {
    [ink.id]: fallback(ink.rpcUrls.default.http.map(url => http(url))),
    [mainnet.id]: http(),
    [optimism.id]: http(),
    [arbitrum.id]: http(),
    [base.id]: http(), [polygon.id]: http(), [avalanche.id]: http(),
    [arc.id]: http(), [bsc.id]: http(),
  },
})
