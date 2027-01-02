import { profileUpdateMessage } from '../profile-signature'
import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { useAccount, useSignMessage } from 'wagmi'
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Edit3,
  ArrowUpRight,
  ShieldCheck,
  Receipt,
} from 'lucide-react'
import { formatAddress } from '../contract'
import type { PatronTier, ProfileMetadata } from '../types'
import './profile-surfaces.css'

interface ProfileDrawerProps {
  isOpen:             boolean
  onClose:            () => void
  address:            string | undefined
  explorerBase:       string
  // Profile hook data
  metadata:           ProfileMetadata
  displayMoniker:     string
  updateProfile:      (patch: Partial<ProfileMetadata>, auth?: { signature?: string; issuedAt?: number }) => void
  patronTier:         PatronTier
  disconnectWallet?: () => void
  openInvoices: () => void
}

export function ProfileDrawer({
  isOpen,
  onClose,
  address,
  explorerBase,
  metadata,
  displayMoniker,
  updateProfile,
  patronTier,
  openInvoices,
  disconnectWallet,
}: ProfileDrawerProps) {
  const { isConnected } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const [isEditing,   setIsEditing]   = useState(false)
  const [copied,      setCopied]      = useState(false)

  const dialog = useRef<HTMLDialogElement>(null)
  const reduceMotion = useReducedMotion()
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
  const offscreen = mobile ? { y: '100%', x: 0 } : { x: '100%', y: 0 }
  useEffect(() => {
    if (!isOpen) return
    const panel = dialog.current
    panel?.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      panel?.close()
      document.body.style.overflow = overflow
    }
  }, [isOpen, address])

  const [editAvatar, setEditAvatar] = useState(metadata.avatarUrl || '')
  const [editName,    setEditName]    = useState(metadata.moniker)
  const [editBio,     setEditBio]     = useState(metadata.bio)
  const [editSocial,  setEditSocial]  = useState(metadata.socialHandle)

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    const patch = {
      ...metadata,
      avatarUrl: editAvatar.trim(),
      moniker: editName.trim(),
      bio: editBio.trim(),
      socialHandle: editSocial.trim(),
    }
    let auth: { signature?: string; issuedAt?: number } | undefined
    if (isConnected && address) {
      try {
        const issuedAt = Date.now()
        const message = profileUpdateMessage(address, issuedAt, patch)
        const signature = await signMessageAsync({ message })
        auth = { signature, issuedAt }
      } catch {
        // User rejected or wallet unavailable — local update still succeeds
      }
    }
    updateProfile(patch, auth)
    setIsEditing(false)
  }

  async function handleCopy() {
    if (!address) return
    try { await navigator.clipboard.writeText(address) } catch { return }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <dialog ref={dialog} className="profile-overlay" aria-label="Profile" onCancel={e => {e.preventDefault();onClose()}}>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'absolute', inset: 0,
              background: 'rgba(24,23,21,0.68)',
            }}
          />

          {/* Drawer Body */}
          <motion.aside
            className="profile-drawer"
            initial={reduceMotion ? false : offscreen}
            animate={{ x: 0, y: 0 }}
            exit={offscreen}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 480,
              height: '100dvh',
              background: 'var(--bg)',
              borderLeft: '1px solid var(--line)',
              boxShadow: 'var(--shadow-modal)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              zIndex: 10,
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="profile-drawer-header" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '16px 20px', borderBottom: '1px solid var(--line)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)', letterSpacing: '0.04em' }}>
                  Profile
                </span>
                <span style={{
                  background: 'var(--s1)', border: '1px solid var(--line)',
                  borderRadius: 6, fontSize: 10, padding: '2px 7px', color: 'var(--ink2)', fontFamily: 'var(--mono)',
                }}>
                  Ink Mainnet
                </span>
              </div>
              <button
                onClick={onClose}
                aria-label="Close profile"
                style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--s1)', border: '1px solid var(--line)',
                  display: 'grid', placeItems: 'center', color: 'var(--mute)',
                  cursor: 'pointer', transition: 'all .15s',
                }}
              >
                <X size={17} />
              </button>
            </div>

            {/* Scrollable Container */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 20px 40px' }} className="scrollbar-none">
              
              {/* Profile Card Summary */}
              <div
                className="profile-summary-card"
                style={{
                  background: 'var(--card-top)',
                  border: '1px solid var(--line-gold)',
                  borderRadius: 18,
                  padding: '18px 20px',
                  boxShadow: 'var(--shadow-sm)',
                  position: 'relative',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Unified Notion Richman Patron Avatar */}
                    <div style={{
                      width: 52, height: 52, borderRadius: 14,
                      background: '#f7f5ee',
                      border: '1px solid var(--line)',
                      overflow: 'hidden',
                      flexShrink: 0,
                      boxShadow: 'none',
                    }}>
                      <img
                        src={metadata.avatarUrl?.startsWith('https://') ? metadata.avatarUrl : '/richman-avatar.jpg'}
                        referrerPolicy="no-referrer"
                        onError={e => {if (e.currentTarget.getAttribute('src') !== '/richman-avatar.jpg') e.currentTarget.src = '/richman-avatar.jpg'}}
                        alt="Patron avatar"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%', display: 'block' }}
                      />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3 style={{ font: '600 18px var(--serif)', color: 'var(--ink)' }}>
                          {displayMoniker}
                        </h3>
                        {address && <span className="profile-tier-badge" style={{
                          background: 'rgba(212,175,55,0.14)', border: '1px solid var(--line-gold)',
                          color: 'var(--gold)', fontSize: 10, fontWeight: 700,
                          padding: '2px 7px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4,
                        }}>
                          <ShieldCheck size={12} aria-hidden="true" />
                          <span>{patronTier.name}</span>
                        </span>}
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--mute)', marginTop: 2 }}>
                        {metadata.bio}
                      </p>
                    </div>
                  </div>

                  {address && <button
                    onClick={() => {
                      setEditAvatar(metadata.avatarUrl || '')
                      setEditName(metadata.moniker)
                      setEditBio(metadata.bio)
                      setEditSocial(metadata.socialHandle)
                      setIsEditing(!isEditing)
                    }}
                    style={{
                      padding: '6px 10px', borderRadius: 8,
                      background: isEditing ? 'var(--accent-subtle)' : 'var(--s1)',
                      border: '1px solid var(--line)',
                      color: isEditing ? 'var(--gold)' : 'var(--mute)',
                      fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 5,
                    }}
                  >
                    <Edit3 size={13} />
                    <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                  </button>}
                </div>

                {/* Wallet row */}
                {address && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)',
                  }}>
                    <span style={{ fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--ink2)' }}>
                      {formatAddress(address)}
                    </span>
                    <button
                      onClick={handleCopy}
                      style={{
                        background: 'none', border: 0, color: copied ? 'var(--ok)' : 'var(--mute)',
                        cursor: 'pointer', padding: 2, display: 'grid', placeItems: 'center',
                      }}
                      title="Copy address"
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <a
                      href={`${explorerBase}/address/${address}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: 'var(--mute)', display: 'grid', placeItems: 'center',
                        textDecoration: 'none', marginLeft: 'auto',
                      }}
                      title="View on Ink Explorer"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                )}
              </div>

              {/* Inline Edit Form */}
              {isEditing && (
                <form
                  onSubmit={handleSaveProfile}
                  style={{
                    background: 'var(--card)', border: '1px solid var(--line)',
                    borderRadius: 14, padding: '16px 18px', marginBottom: 20,
                    display: 'flex', flexDirection: 'column', gap: 12,
                  }}
                >
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)' }}>Update Profile</h4>
                  <label style={{fontSize:12, color:'var(--mute)'}}>Profile photo URL
                    <input type="url" pattern="https://.+" maxLength={500} placeholder="https://…" value={editAvatar} onChange={e=>setEditAvatar(e.target.value)}
                      style={{display:'block',marginTop:4,width:'100%',color:'var(--ink)',background:'var(--s1)',border:'1px solid var(--line)',borderRadius:8,padding:'8px 12px'}}/>
                  </label>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Display Moniker / Alias
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      placeholder="e.g. Sir Marcus, Anonymous Whale"
                      maxLength={40}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Bio / Philanthropic Statement
                    </label>
                    <input
                      type="text"
                      value={editBio}
                      onChange={e => setEditBio(e.target.value)}
                      placeholder="e.g. Relieving medical debt on Ink"
                      maxLength={120}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 11, color: 'var(--mute)', marginBottom: 4 }}>
                      Social Handle (X / Farcaster)
                    </label>
                    <input
                      type="text"
                      value={editSocial}
                      onChange={e => setEditSocial(e.target.value)}
                      placeholder="@username"
                      maxLength={30}
                      style={{
                        width: '100%', background: 'var(--s1)', border: '1px solid var(--line)',
                        borderRadius: 8, padding: '8px 12px', fontSize: 13, color: 'var(--ink)', outline: 'none',
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{
                    background: 'var(--primary)',
                    color: 'var(--on-primary)', border: 0, borderRadius: 8, padding: '9px 0',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer', marginTop: 4,
                    }}
                  >
                    Save Changes
                  </button>
                </form>
              )}

              {!isEditing && (address ? (
                <>
                <button type="button" className="gb-invoices" onClick={openInvoices}>
                  <Receipt size={17}/> My invoices <ArrowUpRight size={16}/>
                </button>
                {disconnectWallet && <button type="button" className="gb-disconnect" onClick={disconnectWallet}>Disconnect wallet</button>}
                </>
              ) : <p className="gb-profile-tip">Connect your wallet at the top right to edit your profile and access your invoices.</p>)}
            </div>
          </motion.aside>
        </dialog>
      )}
    </AnimatePresence>
  )
}
