import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { formatUnits } from 'viem'
import { USDC_DECIMALS, formatAddress } from '../contract'
import type { ActivityItem, PatronTier, ProfileMetadata } from '../types'

export const PATRON_TIERS: PatronTier[] = [
  { name: 'Centurion Titan', level: 'Titan',  color: '#e5c158', badge: '💎', thresholdUSD: 2500 },
  { name: 'Sovereign',       level: 'Gold',   color: '#d4af37', badge: '🥇', thresholdUSD: 500  },
  { name: 'Baron',           level: 'Silver', color: '#c0c0c0', badge: '🥈', thresholdUSD: 100  },
  { name: 'Benefactor',      level: 'Bronze', color: '#cd7f32', badge: '🥉', thresholdUSD: 0    },
]

export function calculatePatronTier(settledUSD: number): PatronTier {
  for (const tier of PATRON_TIERS) {
    if (settledUSD >= tier.thresholdUSD) {
      return tier
    }
  }
  return PATRON_TIERS[PATRON_TIERS.length - 1]
}

export function useProfile(address: string | undefined, activity: ActivityItem[]) {
  const normAddress = address?.toLowerCase()

  // ── Profile Metadata ────────────────────────────────────────────────────────
  const cached = useMemo<ProfileMetadata>(() => {
    if (!normAddress) {
      return { moniker: '', bio: '', avatarUrl: '', socialHandle: '' }
    }
    try {
      const saved = localStorage.getItem(`goodburn_profile_${normAddress}`)
      if (saved) return JSON.parse(saved)
    } catch { /* fallback */ }
    return {
      moniker: '',
      bio: 'Private Philanthropist on Ink Network',
      avatarUrl: '',
      socialHandle: '',
    }
  }, [normAddress])
  const [profile, setProfile] = useState<{ wallet: string; data: ProfileMetadata }>()
  const metadata = profile && profile.wallet === normAddress ? profile.data : cached
  const revision = useRef(0)

  useEffect(() => {
    if (!normAddress) return
    const initialRevision = revision.current
    let cancelled = false
    fetch(`/api/profile/${normAddress}`)
      .then(r => (r.ok ? r.json() : null))
      .then((remote: (ProfileMetadata & { updatedAt?: number }) | null) => {
        if (cancelled || revision.current !== initialRevision || !remote || !remote.updatedAt) return
        const next: ProfileMetadata = {
          moniker: remote.moniker ?? '',
          bio: remote.bio ?? '',
          avatarUrl: remote.avatarUrl ?? '',
          socialHandle: remote.socialHandle ?? '',
        }
        setProfile({ wallet: normAddress, data: next })
        try { localStorage.setItem(`goodburn_profile_${normAddress}`, JSON.stringify(next)) } catch { /* ignore */ }
      })
      .catch(() => { /* offline fallback */ })
    return () => { cancelled = true }
  }, [normAddress])

  const updateProfile = useCallback((
    patch: Partial<ProfileMetadata>,
    auth?: { signature?: string; issuedAt?: number },
  ) => {
    if (!normAddress) return
    revision.current++
    const updated = { ...metadata, ...patch }
    setProfile({ wallet: normAddress, data: updated })
    try {
      localStorage.setItem(`goodburn_profile_${normAddress}`, JSON.stringify(updated))
    } catch { /* ignore */ }
    if (auth?.signature && auth.issuedAt) fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: normAddress,
        ...updated,
        signature: auth.signature, issuedAt: auth.issuedAt,
      }),
    }).catch(() => { /* offline fallback */ })
  }, [normAddress, metadata])

  // ── Computed Patron Activity (Payer Mode) ───────────────────────────────────
  const receipts = useMemo(() => {
    if (!normAddress || !Array.isArray(activity)) return []
    return activity
      .filter(a => a && a.payer && typeof a.payer === 'string' && a.payer.toLowerCase() === normAddress)
      .sort((a, b) => Number((b.timestamp ?? 0n) - (a.timestamp ?? 0n)))
  }, [activity, normAddress])

  const totalSettled = useMemo(() => {
    return receipts.reduce((sum, r) => {
      const val = typeof r.amount === 'bigint' ? r.amount : BigInt(r.amount ?? 0)
      return sum + val
    }, 0n)
  }, [receipts])

  const totalSettledUSD = useMemo(() => {
    try {
      return parseFloat(formatUnits(totalSettled, USDC_DECIMALS)) || 0
    } catch {
      return 0
    }
  }, [totalSettled])

  const billsClearedCount = useMemo(() => {
    return new Set(receipts.filter(r => r && r.billId != null).map(r => r.billId.toString())).size
  }, [receipts])

  const patronTier = useMemo(() => {
    return calculatePatronTier(totalSettledUSD)
  }, [totalSettledUSD])

  // Display moniker fallback
  const displayMoniker = metadata.moniker.trim() || (address ? formatAddress(address) : 'Guest')

  return {
    metadata,
    displayMoniker,
    updateProfile,
    // Patron
    totalSettled,
    totalSettledUSD,
    billsClearedCount,
    patronTier,
    receipts,
  }
}
