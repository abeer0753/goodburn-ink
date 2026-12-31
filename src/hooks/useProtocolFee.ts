import { useReadContract } from 'wagmi'
import { GOODBURN_ABI, GOODBURN_ADDRESS, INK_MAINNET_ID, isMainnetReady } from '../contract'

export function useProtocolFee(external: boolean) {
  const { data, isError } = useReadContract({
    abi: GOODBURN_ABI,
    address: GOODBURN_ADDRESS,
    chainId: INK_MAINNET_ID,
    functionName: external ? 'manualFeeBps' : 'feeBps',
    query: { enabled: isMainnetReady(), refetchInterval: 30_000 },
  })
  return !isError && typeof data === 'bigint' ? Number(data) : null
}

export function feeLabel(bps: number | null) {
  return bps == null ? 'Fee unavailable' : (bps / 100) + '% fee'
}
