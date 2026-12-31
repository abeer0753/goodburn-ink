import { createConfig, http, fallback } from 'wagmi'
import { ink as inkChain, mainnet } from 'wagmi/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'

export const ink = {
  ...inkChain,
  rpcUrls: { default: { http: ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'] } },
  blockExplorers: { default: { name: 'Ink Explorer', url: 'https://explorer.inkonchain.com' } },
} as const
export const INK_MAINNET_CHAIN_ID = ink.id
const chains = [ink, mainnet] as const // Ethereum for ENS only
for (const chain of chains) registerChain(chain.id, chain.rpcUrls.default.http[0])
export const config = createConfig({
  chains,
  connectors: [injected()],
  transports: {
    [ink.id]: fallback(ink.rpcUrls.default.http.map(url => http(url))),
    [mainnet.id]: http(),
  },
})
