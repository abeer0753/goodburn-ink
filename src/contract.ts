/**
 * GoodBurn contract config — Ink Mainnet only.
 * Set VITE_GOODBURN_INK_MAINNET_ADDRESS to the confirmed Ink Mainnet deployment.
 */
import { isAddress } from 'viem'
import artifact from '../contracts/out/GoodBurn.sol/GoodBurn.json'

export const GOODBURN_ABI = artifact.abi

export const INK_MAINNET_ID = 57073
export type GoodBurnChainId = typeof INK_MAINNET_ID

export const USDC_DECIMALS = 6
export const USDC_ADDRESS = '0x2D270e6886d130D724215A266106e6832161EAEd' as const
export const USDC_ADDRESS_BY_CHAIN: Record<number, `0x${string}`> = {
  [INK_MAINNET_ID]: USDC_ADDRESS,
}

const configuredMainnetAddress = import.meta.env?.VITE_GOODBURN_INK_MAINNET_ADDRESS
export const GOODBURN_ADDRESS = (
  typeof configuredMainnetAddress === 'string' && isAddress(configuredMainnetAddress) && !/^0x0{40}$/i.test(configuredMainnetAddress)
    ? configuredMainnetAddress
    : ''
) as `0x${string}`

export const GOODBURN_ADDRESS_BY_CHAIN: Record<GoodBurnChainId, `0x${string}`> = {
  [INK_MAINNET_ID]: GOODBURN_ADDRESS,
}

export function getGoodBurnAddress(chainId: number): `0x${string}` {
  return (chainId === INK_MAINNET_ID ? GOODBURN_ADDRESS : '0x') as `0x${string}`
}

export function isGoodBurnChain(chainId: number | undefined): chainId is GoodBurnChainId {
  return chainId === INK_MAINNET_ID
}

export function isMainnetReady(): boolean {
  return (GOODBURN_ADDRESS as string) !== ''
}

export const EXPLORER_BASE = 'https://explorer.inkonchain.com'
export const EXPLORER_BASE_BY_CHAIN: Record<GoodBurnChainId, string> = {
  [INK_MAINNET_ID]: EXPLORER_BASE,
}

export function txUrl(hash: string, _chainId: number = INK_MAINNET_ID) {
  return `${EXPLORER_BASE}/tx/${hash}`
}

export function addressUrl(addr: string, _chainId: number = INK_MAINNET_ID) {
  return `${EXPLORER_BASE}/address/${addr}`
}

export function formatAddress(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}
