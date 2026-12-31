/**
 * usePreApprove — one-time max-allowance approval so future payments
 * never need an extra wallet confirmation.
 *
 * Once the payer calls approve(GoodBurn, maxUint256) this hook returns
 * isApproved=true and the PaySheet skips the approve step entirely.
 */
import { useWriteContract, useWaitForTransactionReceipt, useAccount, useReadContract, useSwitchChain } from 'wagmi'
import { erc20Abi, maxUint256 } from 'viem'
import { getGoodBurnAddress, USDC_ADDRESS_BY_CHAIN, INK_MAINNET_ID, isMainnetReady } from '../contract'

export function usePreApprove() {
  const { address, chainId: walletChainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const chainId = INK_MAINNET_ID
  const contractAddress = getGoodBurnAddress(chainId)
  const usdcAddress     = USDC_ADDRESS_BY_CHAIN[chainId]

  const { data: allowance, refetch } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contractAddress] : undefined,
    chainId,
    query: { enabled: !!address && isMainnetReady(), refetchInterval: 8000 },
  })

  const { writeContractAsync, isPending, data: hash, error } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash })

  // Considered "pre-approved" when allowance covers at least half of maxUint256
  const isApproved = allowance !== undefined && allowance >= maxUint256 / 2n

  async function preApprove() {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (walletChainId !== chainId) await switchChainAsync({ chainId })
    await writeContractAsync({
      chainId,
      address: usdcAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [contractAddress, maxUint256],
    })
    void refetch()
  }

  return { isApproved, preApprove, isPending, isConfirming, isSuccess, error, allowance }
}
