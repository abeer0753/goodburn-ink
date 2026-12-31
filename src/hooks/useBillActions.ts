import { useWriteContract, useWaitForTransactionReceipt, useAccount, useSwitchChain, useReadContract, usePublicClient } from 'wagmi'
import { parseUnits, erc20Abi, maxUint256 } from 'viem'
import { useState } from 'react'
import {
  GOODBURN_ABI, getGoodBurnAddress, USDC_ADDRESS_BY_CHAIN,
  USDC_DECIMALS, INK_MAINNET_ID, isMainnetReady,
} from '../contract'

/** Returns the Ink chain ID the wallet is on, defaulting to Ink Mainnet. */
function useMainnetChainId() {
  return INK_MAINNET_ID
}

export function usePayBill(targetContractAddress?: `0x${string}`) {
  const { chainId, address } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const mainnetChainId = useMainnetChainId()
  const contractAddress = getGoodBurnAddress(mainnetChainId)
  const usdcAddress = USDC_ADDRESS_BY_CHAIN[mainnetChainId]
  const publicClient = usePublicClient({ chainId: mainnetChainId })

  // Read current allowance — used to skip the approve step when pre-approved
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contractAddress] : undefined,
    chainId: mainnetChainId,
    query: { enabled: !!address && isMainnetReady() },
  })

  // Separate hooks so approve hash doesn't overwrite pay hash
  const approve = useWriteContract()
  const pay     = useWriteContract()
  const [isApprovalConfirming, setIsApprovalConfirming] = useState(false)
  const { isLoading: isPaymentConfirming, data: payReceipt } = useWaitForTransactionReceipt({ hash: pay.data, chainId: mainnetChainId, pollingInterval: 500 })
  const isConfirming = isApprovalConfirming || isPaymentConfirming
  const isSuccess = payReceipt?.status === 'success'

  const wrongChain  = chainId !== INK_MAINNET_ID
  const isPending   = approve.isPending || pay.isPending
  const isApproved  = allowance !== undefined && allowance >= maxUint256 / 2n

  async function ensureMainnet() {
    if (targetContractAddress && targetContractAddress.toLowerCase() !== contractAddress.toLowerCase()) throw new Error('Unexpected Ink contract')
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (chainId !== INK_MAINNET_ID) {
      await switchChainAsync({ chainId: INK_MAINNET_ID })
    }
  }

  async function approveIfNeeded(amountRaw: bigint) {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (allowance && allowance >= amountRaw) return
    if (!publicClient) throw new Error('Ink RPC is unavailable')
    const approvalHash = await approve.writeContractAsync({
      account: address,
      chainId: mainnetChainId,
      address: usdcAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [contractAddress, amountRaw],
    })
    setIsApprovalConfirming(true)
    try {
      const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash: approvalHash, pollingInterval: 500 })
      if (approvalReceipt.status !== 'success') throw new Error('USDC approval transaction failed')
    } finally {
      setIsApprovalConfirming(false)
    }
  }

  async function payBill(billId: bigint, amountUSDC: string, txNote: string) {
    await ensureMainnet()
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    // Only approve if current allowance is insufficient
    await approveIfNeeded(amountRaw)
    await pay.writeContractAsync({
      account: address,
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBill',
      args: [billId, txNote],
    })
  }

  async function contribute(billId: bigint, amountUSDC: string, txNote: string) {
    await ensureMainnet()
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    await approveIfNeeded(amountRaw)
    await pay.writeContractAsync({
      account: address,
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'contribute',
      args: [billId, amountRaw, txNote],
    })
  }

  async function payBatch(
    items: { billId: bigint; remainingRaw: bigint }[],
    txNote: string,
    onProgress?: (completed: number, total: number) => void,
  ) {
    if (items.length === 0) return
    await ensureMainnet()
    const totalRaw = items.reduce((sum, item) => sum + item.remainingRaw, 0n)
    await approveIfNeeded(totalRaw)
    await pay.writeContractAsync({
      account: address,
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBatch',
      args: [items.map(i => i.billId), txNote],
    })
    onProgress?.(items.length, items.length)
  }

  async function payBatchFromVault(
    items: { billId: bigint; remainingRaw: bigint }[],
    txNote: string,
    onProgress?: (completed: number, total: number) => void,
  ) {
    if (items.length === 0) return
    await ensureMainnet()
    await pay.writeContractAsync({
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'payBatchFromVault',
      args: [items.map(i => i.billId), txNote],
    })
    onProgress?.(items.length, items.length)
  }

  function reset() {
    approve.reset()
    pay.reset()
    void refetchAllowance()
  }

  return {
    payBill, contribute, payBatch, payBatchFromVault, isPending, isConfirming, isSuccess, isApproved,
    hash: pay.data, error: payReceipt?.status === 'reverted' ? new Error('Payment transaction reverted') : pay.error ?? approve.error, reset, wrongChain,
    allowance,
  }
}

export function useDonorVault() {
  const { chainId, address } = useAccount()
  const mainnetChainId = useMainnetChainId()
  const contractAddress = getGoodBurnAddress(mainnetChainId)
  const usdcAddress = USDC_ADDRESS_BY_CHAIN[mainnetChainId]

  const { data: vaultRaw, refetch: refetchVault } = useReadContract({
    address: contractAddress,
    abi: GOODBURN_ABI,
    functionName: 'donorBalance',
    args: address ? [address] : undefined,
    chainId: mainnetChainId,
    query: { enabled: !!address && isMainnetReady() },
  })

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, contractAddress] : undefined,
    chainId: mainnetChainId,
    query: { enabled: !!address && isMainnetReady() },
  })

  const write = useWriteContract()
  const wrongChain = chainId !== INK_MAINNET_ID
  const { switchChainAsync } = useSwitchChain()

  async function ensureMainnet() {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (chainId !== INK_MAINNET_ID) await switchChainAsync({ chainId: INK_MAINNET_ID })
  }

  async function deposit(amountUSDC: string) {
    await ensureMainnet()
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    if (!allowance || allowance < amountRaw) {
      await write.writeContractAsync({
        chainId: mainnetChainId,
        address: usdcAddress,
        abi: erc20Abi,
        functionName: 'approve',
        args: [contractAddress, amountRaw],
      })
    }
    await write.writeContractAsync({
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'deposit',
      args: [amountRaw],
    })
    void refetchVault()
    void refetchAllowance()
  }

  async function withdraw(amountUSDC: string) {
    await ensureMainnet()
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    await write.writeContractAsync({
      chainId: mainnetChainId,
      address: contractAddress,
      abi: GOODBURN_ABI,
      functionName: 'withdraw',
      args: [amountRaw],
    })
    void refetchVault()
  }

  return {
    vaultRaw: (vaultRaw as bigint | undefined) ?? 0n,
    deposit,
    withdraw,
    refetchVault,
    isPending: write.isPending,
    error: write.error,
    wrongChain,
  }
}

export function useCreateBill() {
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, isPending, data: hash, error, reset } = useWriteContract()
  const { isLoading: isConfirming, data: createReceipt } = useWaitForTransactionReceipt({ hash, pollingInterval: 500 })
  const isSuccess = createReceipt?.status === 'success'

  const wrongChain = chainId !== INK_MAINNET_ID

  async function createBill(
    amountUSDC: string,
    metadataURI: string,
    deadlineTs: number,
    payoutAddress: `0x${string}` = '0x0000000000000000000000000000000000000000',
    isExternalLink = false,
  ) {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (wrongChain) await switchChainAsync({ chainId: INK_MAINNET_ID })
    const targetChainId = INK_MAINNET_ID
    const amountRaw = parseUnits(amountUSDC, USDC_DECIMALS)
    return await writeContractAsync({
      chainId: targetChainId,
      address: getGoodBurnAddress(targetChainId),
      abi: GOODBURN_ABI,
      functionName: 'createBill',
      args: isExternalLink
        ? [amountRaw, metadataURI, BigInt(deadlineTs), payoutAddress, true]
        : [amountRaw, metadataURI, BigInt(deadlineTs), payoutAddress],
    })
  }

  return { createBill, isPending, isConfirming, isSuccess, hash, error: createReceipt?.status === 'reverted' ? new Error('Bill creation transaction reverted') : error, reset, wrongChain }
}

export function usePassBill() {
  const mainnetChainId      = useMainnetChainId()
  const contractAddress = getGoodBurnAddress(mainnetChainId)
  const { writeContractAsync } = useWriteContract()
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  async function passBill(billId: bigint) {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (chainId !== INK_MAINNET_ID) await switchChainAsync({ chainId: INK_MAINNET_ID })
    await writeContractAsync({ chainId: INK_MAINNET_ID, address: contractAddress, abi: GOODBURN_ABI, functionName: 'passBill', args: [billId] })
  }
  return { passBill }
}

export function useCancelBill() {
  const mainnetChainId      = useMainnetChainId()
  const contractAddress = getGoodBurnAddress(mainnetChainId)
  const { writeContractAsync, isPending, data: hash } = useWriteContract()
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash, pollingInterval: 500 })
  async function cancelBill(billId: bigint) {
    if (!isMainnetReady()) throw new Error('GoodBurn Ink Mainnet contract is not configured')
    if (chainId !== INK_MAINNET_ID) await switchChainAsync({ chainId: INK_MAINNET_ID })
    await writeContractAsync({ chainId: INK_MAINNET_ID, address: contractAddress, abi: GOODBURN_ABI, functionName: 'cancelBill', args: [billId] })
  }
  return { cancelBill, isPending, isConfirming, isSuccess }
}

