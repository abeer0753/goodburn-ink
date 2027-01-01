import { parseUnits } from 'viem'
export interface AdminTransitionRow {
  payoutMode: 'direct' | 'external'
  onchainBillId: string | null
  txHash: string | null
  fulfillmentStatus: string
  donorTxHash: string | null
  amountUsdc: string
  fulfillmentProof?: string | null
  fundedUsdc: string
  verificationStatus: string
}

export type AdminAction = 'verify' | 'mark_manual_paid' | 'reject'

export function validateAdminTransition(action: AdminAction, row: AdminTransitionRow, proof = ''): string | null {
  if (typeof proof !== 'string' || proof.length > 2048) return 'Invalid proof'
  if (action !== 'mark_manual_paid' && proof.trim()) return 'Proof requires manual payout'
  if (action === 'verify') {
    if (row.fulfillmentStatus !== 'awaiting_donor') return 'Review cannot complete a payout'
    if (row.verificationStatus !== 'pending_review') return 'Request is not pending review'
    if (!row.onchainBillId || !row.txHash) return 'Confirmed on-chain bill link required before approval'
    return null
  }

  if (action === 'mark_manual_paid') {
    if (row.payoutMode !== 'external') return 'Manual payout applies only to external bills'
    if (row.verificationStatus !== 'verified') return 'Request must be approved before manual payout'
    if (!row.onchainBillId || !row.txHash || !row.donorTxHash || row.fulfillmentStatus !== 'donor_paid_pending_manual') {
      return 'Confirmed donor payment required before manual payout'
    }
    if (row.fulfillmentProof) return 'Existing proof cannot be replaced'
    if (![row.amountUsdc,row.fundedUsdc].every(v=>/^\d+(\.\d{1,6})?$/.test(v)) ||
        parseUnits(row.amountUsdc,6) <= 0n || parseUnits(row.amountUsdc,6) !== parseUnits(row.fundedUsdc,6))
      return 'Full funding required'
    if (!proof.trim()) return 'Manual payout proof is required'
    return null
  }

  if (row.verificationStatus !== 'pending_review') return 'Request is not pending review'
  if (Number(row.fundedUsdc) !== 0 || row.donorTxHash) return 'Funded bill cannot be rejected'
  return null
}
