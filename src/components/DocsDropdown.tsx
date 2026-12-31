import { useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ExternalLink, Mail, ShieldCheck, Sparkles, TrendingUp, X, Layers } from 'lucide-react'
import { GOODBURN_ADDRESS_BY_CHAIN, INK_MAINNET_ID, addressUrl } from '../contract'

type DocSectionId = 'overview' | 'how-it-works' | 'security'

interface DocSection {
  id: DocSectionId
  title: string
  subtitle: string
  icon: typeof BookOpen
  badge: string
  summary: string
  bullets: { heading: string; body: string }[]
}

const DOC_SECTIONS: DocSection[] = [
  { id: 'overview', title: 'GoodBurn on Ink', subtitle: 'Community bill relief', icon: Layers, badge: 'Ink',
    summary: 'Request help with a bill or contribute to a request you choose.',
    bullets: [{ heading: 'Request help', body: 'Describe the expense and the amount you need. Keep personal details out of public fields.' }] },
  { id: 'how-it-works', title: 'Funding a bill', subtitle: 'Native USDC', icon: BookOpen, badge: 'Payments',
    summary: 'Connect your wallet to Ink Mainnet. Keep ETH for network fees.',
    bullets: [{ heading: 'Pay or contribute', body: 'Check the recipient and amount, approve USDC and confirm the payment. Open the receipt in Ink Explorer.' }] },
  { id: 'security', title: 'Before paying', subtitle: 'Review your transaction', icon: ShieldCheck, badge: 'Safety',
    summary: 'Payments are public and irreversible. A review cannot guarantee a request is genuine.',
    bullets: [{ heading: 'Direct payments', body: 'Funds go to the designated wallet. Paying a wallet does not prove a vendor received payment.' }] },
]

export function DocsDropdown() {
  const [open, setOpen] = useState(false)
  const [activeDoc, setActiveDoc] = useState<DocSectionId | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        setActiveDoc(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  const contractAddress = GOODBURN_ADDRESS_BY_CHAIN[INK_MAINNET_ID]
  const activeSection = DOC_SECTIONS.find(s => s.id === activeDoc) ?? null

  return (
    <>
      <div ref={menuRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            height: 34,
            padding: '0 12px',
            borderRadius: 99,
            border: '1px solid var(--line)',
            background: 'var(--s1)',
            color: 'var(--ink)',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <BookOpen size={14} />
          <span>Docs</span>
          <ChevronDown size={13} style={{ opacity: 0.7, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
        </button>

        {open && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              width: 272,
              background: 'color-mix(in srgb, var(--s1) 74%, transparent)',
              backdropFilter: 'blur(18px) saturate(160%)',
              WebkitBackdropFilter: 'blur(18px) saturate(160%)',
              border: '1px solid var(--line)',
              borderRadius: 16,
              padding: 8,
              boxShadow: '0 18px 40px rgba(0,0,0,0.18)',
              zIndex: 60,
            }}
          >
            <div style={{ padding: '6px 10px 4px', fontSize: 10.5, fontWeight: 700, color: 'var(--mute)', letterSpacing: '0.06em' }}>
              DOCUMENTATION
            </div>
            {DOC_SECTIONS.map(sec => {
              const Icon = sec.icon
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setActiveDoc(sec.id)
                    setOpen(false)
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: 0,
                    background: 'transparent',
                    color: 'var(--ink)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  <Icon size={15} style={{ color: 'var(--primary)', marginTop: 2, flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.25 }}>{sec.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--mute)', marginTop: 1 }}>{sec.subtitle}</div>
                  </div>
                </button>
              )
            })}

            <div style={{ height: 1, background: 'var(--line)', margin: '6px 6px' }} />

            <div style={{ padding: '4px 10px', fontSize: 10.5, fontWeight: 700, color: 'var(--mute)', letterSpacing: '0.06em' }}>
              PROTOCOL &amp; SOCIAL
            </div>

            <a
              href={addressUrl(contractAddress, INK_MAINNET_ID)}
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--ink)',
                textDecoration: 'none',
                fontSize: 12.5,
                fontWeight: 600,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={14} style={{ color: 'var(--ok)' }} />
                Ink Explorer Contract
              </span>
              <ExternalLink size={12} style={{ color: 'var(--mute)' }} />
            </a>

            <a
              href="https://x.com/GoodBurn_app"
              target="_blank"
              rel="noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--ink)',
                textDecoration: 'none',
                fontSize: 12.5,
                fontWeight: 600,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 800, fontSize: 13, width: 14, textAlign: 'center' }}>𝕏</span>
                @GoodBurn_app
              </span>
              <ExternalLink size={12} style={{ color: 'var(--mute)' }} />
            </a>

            <a
              href="mailto:support@goodburn.online"
              role="menuitem"
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--ink)',
                textDecoration: 'none',
                fontSize: 12.5,
                fontWeight: 600,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--s2)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Mail size={14} style={{ color: 'var(--primary)' }} />
                Support · support@goodburn.online
              </span>
            </a>
          </div>
        )}
      </div>

      {activeSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSection.title}
          onClick={() => setActiveDoc(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(12, 11, 9, 0.45)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: 'min(100%, 660px)',
              maxHeight: '86vh',
              overflowY: 'auto',
              background: 'color-mix(in srgb, var(--s1) 80%, transparent)',
              backdropFilter: 'blur(22px) saturate(160%)',
              WebkitBackdropFilter: 'blur(22px) saturate(160%)',
              border: '1px solid var(--line)',
              borderRadius: 22,
              padding: 22,
              boxShadow: '0 24px 64px rgba(0,0,0,0.32)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <span style={{
                  display: 'inline-block',
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  color: 'var(--primary)',
                  background: 'var(--s2)',
                  border: '1px solid var(--line)',
                  borderRadius: 99,
                  padding: '3px 10px',
                  marginBottom: 8,
                }}>
                  {activeSection.badge}
                </span>
                <h2 style={{ font: '700 22px var(--serif)', color: 'var(--ink)', margin: 0 }}>
                  {activeSection.title}
                </h2>
                <p style={{ fontSize: 13, color: 'var(--mute)', margin: '4px 0 0' }}>
                  {activeSection.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDoc(null)}
                aria-label="Close documentation"
                style={{
                  width: 34, height: 34, borderRadius: 10, border: '1px solid var(--line)',
                  background: 'var(--s2)', color: 'var(--ink)', display: 'grid', placeItems: 'center', cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Section Tabs */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DOC_SECTIONS.map(s => {
                const selected = s.id === activeSection.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveDoc(s.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 99,
                      border: selected ? '1px solid var(--primary)' : '1px solid var(--line)',
                      background: selected ? 'var(--primary)' : 'var(--s2)',
                      color: selected ? 'var(--on-primary)' : 'var(--ink)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {s.title}
                  </button>
                )
              })}
            </div>

            <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--ink)', margin: 0 }}>
              {activeSection.summary}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeSection.bullets.map(item => (
                <div
                  key={item.heading}
                  style={{
                    background: 'var(--s2)',
                    border: '1px solid var(--line)',
                    borderRadius: 14,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                    {item.heading}
                  </div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--mute)' }}>
                    {item.body}
                  </div>
                </div>
              ))}
            </div>

            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
              paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--mute)',
            }}>
              <span>Ink Mainnet (57073) · Contract</span>
              <div style={{ display: 'flex', gap: 14 }}>
                <a
                  href={addressUrl(contractAddress, INK_MAINNET_ID)}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}
                >
                  Ink Explorer ↗
                </a>
                <a
                  href="https://x.com/GoodBurn_app"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--ink)', fontWeight: 700, textDecoration: 'none' }}
                >
                  𝕏 @GoodBurn_app ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
