import { zeroAddress, type Address } from 'viem'
import { ink, mainnet, optimism, arbitrum, polygon, avalanche, base, arc, bsc } from 'viem/chains'
import { USDC_ADDRESS } from '../contract'
import stockList from './stocks.json'

export const networks = [ink, mainnet, arbitrum, optimism, polygon, avalanche, base, arc, bsc]
export type Asset = { address: Address; symbol: string; decimals: number; name: string }
export const eth: Asset = { address: zeroAddress, symbol: 'ETH', decimals: 18, name: 'Ether' }
export const usdc: Asset = { address: USDC_ADDRESS, symbol: 'USDC', decimals: 6, name: 'USD Coin' }
const nativeUSD: Record<number, Address> = {
  1: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  42161: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
  10: '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
  57073: USDC_ADDRESS,
  8453: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  137: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  43114: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
  5042: '0x3600000000000000000000000000000000000000',
}
// Backed public assets by symbol, checked against Ink ERC-20 symbol + decimals.
// Never accept arbitrary addresses or substitute tokens by ticker from a quote.
export const stocks = stockList as Asset[]
export function asset(symbol: string, chain: number): Asset {
  const currency = networks.find(n => n.id === chain)?.nativeCurrency
  if (symbol !== 'USDC' && currency?.symbol === symbol)
    return { ...eth, symbol, name: currency.name }
  if (!nativeUSD[chain]) throw Error('Unsupported network')
  if (symbol === 'USDC') return { ...usdc, address: nativeUSD[chain] }
  const stock = stocks.find((s) => s.symbol === symbol)
  if (chain !== 57073 || !stock) throw Error('Unsupported asset')
  return stock
}
export function amountRaw(s: string, decimals: number): bigint {
  const input = s.trim()
  if (input.length > 100 || !/^(?:\d+\.?\d*|\.\d+)$/.test(input)) return 0n
  const [whole, part = ''] = input.split('.')
  if (part.length > decimals) return 0n
  const amount = BigInt(whole + part.padEnd(decimals, '0'))
  return amount < 2n ** 256n ? amount : 0n
}
export type Market = 'bridge' | 'swap' | 'xstocks'
export type Pair = { from: number; to: number; sell: Asset; buy: Asset; amount: bigint; account: Address }
