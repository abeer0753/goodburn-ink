import { createConfig, EVM, getQuote, convertQuoteToRoute, executeRoute, type RouteExtended } from '@lifi/sdk'
import { createWalletClient, custom, type EIP1193Provider } from 'viem'
import type { Connector } from 'wagmi'
import { networks, type Pair } from './assets'

createConfig({
  integrator: 'GoodBurnInk',
  providers: [EVM()],
  preloadChains: false,
  disableVersionCheck: true,
})
export async function quote(p: Pair) {
  const step = await getQuote({
    fromChain: p.from,
    toChain: p.to,
    fromToken: p.sell.address,
    toToken: p.buy.address,
    fromAddress: p.account,
    toAddress: p.account,
    fromAmount: p.amount.toString(),
    slippage: 0.005,
  })
  const a = step.action
  const same = (x?: string, y?: string) => !!x && x.toLowerCase() === y?.toLowerCase()
  if (
    a.fromChainId !== p.from ||
    a.toChainId !== p.to ||
    !same(a.fromToken.address, p.sell.address) ||
    !same(a.toToken.address, p.buy.address) ||
    a.fromToken.decimals !== p.sell.decimals ||
    a.toToken.decimals !== p.buy.decimals ||
    !same(a.fromAddress, p.account) ||
    !same(a.toAddress, p.account) ||
    BigInt(a.fromAmount) !== p.amount ||
    BigInt(step.estimate.toAmountMin) <= 0n
  )
    throw Error('Route details do not match your order.')
  return { step, time: Date.now(), pair: p }
}
export type Offer = Awaited<ReturnType<typeof quote>>
let active = false
export async function runRoute(offer: Offer, connector: Connector, progress: (route: RouteExtended) => void) {
  if (active) throw Error('Another transfer is in progress.')
  if (offer.pair.account === '0x0000000000000000000000000000000000000001')
    throw Error('Connect a wallet and refresh your quote.')
  active = true
  try {
    const { pair: p } = offer
    const provider = (await connector.getProvider()) as EIP1193Provider
    const wallet = async (id: number) => {
      const chain = networks.find((n) => n.id === id)
      if (!chain || id !== p.from) throw Error('Unexpected source network.')
      const client = createWalletClient({ account: p.account, chain, transport: custom(provider) })
      if ((await client.getChainId()) !== id) await client.switchChain({ id })
      const accounts = await provider.request({ method: 'eth_accounts' })
      if (accounts[0]?.toLowerCase() !== p.account.toLowerCase() || (await client.getChainId()) !== id)
        throw Error('Wallet changed. Request a fresh quote.')
      return client
    }
    const client = await wallet(p.from)
    if (Date.now() - offer.time > 45000) throw Error('Quote expired. Request a fresh quote.')
    createConfig({
      integrator: 'GoodBurnInk',
      preloadChains: true,
      disableVersionCheck: true,
      providers: [EVM({ getWalletClient: async () => client, switchChain: wallet })],
    })
    const result = await executeRoute(convertQuoteToRoute(offer.step), {
      disableMessageSigning: true,
      infiniteApproval: false,
      updateRouteHook: progress,
      acceptExchangeRateUpdateHook: async () => false,
    })
    if (!result.steps.every((step) => step.execution?.status === 'DONE'))
      throw Error('Check your wallet for the transfer status.')
    if (p.to === 57073 && p.from !== p.to) await client.switchChain({ id: p.to }).catch(() => {})
  } finally {
    active = false
  }
}
