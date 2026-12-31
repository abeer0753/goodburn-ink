import { GoodBurnLogo } from './GoodBurnLogo'
import type { ReactNode } from 'react'
import './goodburn-discover.css'
import { DiscoverCrowd } from './ui/DiscoverCrowd'
import {
  ArrowLeftRight,
  Bot,
  ChevronsUpDown,
  Compass,
  FileText,
  KeyRound,
  Layers,
  Receipt,
  ShieldCheck,
  Trophy,
  User,
  Wallet,
} from 'lucide-react'
import { useUSDCBalance } from '../hooks/useUSDCBalance'
import { INK_MAINNET_CHAIN_ID } from '../config'
import { DocsDropdown } from './DocsDropdown'
import type { Tab } from '../types'
import type { UserRole } from './WelcomeCover'

interface DesktopShellProps {
  role: UserRole
  onSwitchRole: (next: UserRole) => void
  currentTab: Tab
  onSelectTab: (tab: Tab) => void
  billsOpenCount: number
  address?: `0x${string}`
  isConnected: boolean
  isWrongChain: boolean
  onSwitchChain: (chainId: number) => void
  accountMenu: ReactNode
  onOpenProfile: () => void
  discoverCelebrations: number
  discoverCelebrationPaused: boolean
  children: ReactNode
}

interface NavItem {
  id: Tab
  label: string
  icon: React.ElementType
  badge?: number
}

export function DesktopShell({
  role,
  onSwitchRole,
  currentTab,
  onSelectTab,
  billsOpenCount,
  address,
  isConnected,
  isWrongChain,
  onSwitchChain,
  accountMenu,
  onOpenProfile,
  discoverCelebrations,
  discoverCelebrationPaused,
  children,
}: DesktopShellProps) {
  const { display: usdcDisplay } = useUSDCBalance(address)
  const isMainnet = !isWrongChain

  const isAdminHost = typeof window !== 'undefined' && window.location.hostname.toLowerCase() === 'admin.goodburn.online'

  const finance = ['defi','swap','bridge','xstocks','agent'].includes(currentTab)
  const donorNav: NavItem[] = [
    { id: 'swipe',       label: 'Discover',        icon: Layers },
    { id: 'explore',     label: 'Explore',         icon: Compass },
    { id: 'donations',   label: 'Donations',       icon: Receipt, badge: billsOpenCount > 0 ? billsOpenCount : undefined },
    { id: 'leaderboard', label: 'Benefactors',     icon: Trophy },
    { id: 'defi', label: 'DeFi', icon: ArrowLeftRight },
    ...(!finance ? [{ id: 'agent' as Tab, label: 'Billionaire Agent', icon: Bot }] : []),
    ...(isAdminHost ? [{ id: 'admin' as Tab, label: 'Admin Verify', icon: ShieldCheck }] : []),
  ]

  function openRequesterWorkspace() {
    onSwitchRole('requester')
    onSelectTab('upload')
  }

  return (
    <div
      className={'hidden lg:grid min-h-dvh'+(finance?' df-shell':'')}
      style={{
        gridTemplateColumns: role === 'requester' ? 'minmax(0, 1fr)' : '234px minmax(0, 1fr)',
        background: 'var(--bg)',
      }}
    >
      {/* ── Left Sticky Sidebar ─────────────────────────────────────────────── */}
      {role === 'donor' && <aside
        aria-label="Desktop navigation"
        style={{
          position: 'sticky',
          top: 0,
          height: '100dvh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          padding: '24px 16px 18px',
          background: 'var(--card2)',
          borderRight: '1.5px solid var(--line)',
          zIndex: 20,
        }}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label="GoodBurn home"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: 'none',
            border: 0,
            padding: '0 6px',
            marginBottom: 24,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <GoodBurnLogo />
        </button>

        {/* Primary Sidebar Nav */}
        <nav className="flex flex-col gap-1.5 flex-1">
          {donorNav.map(item => {
            if (finance && item.id==='defi') return (
              <div key="defi" className="df-subnav">
                <span>DeFi</span>
                {(['defi','swap','bridge','xstocks','agent'] as const).map((id,i)=>
                  <button key={id} aria-current={id===currentTab?'page':undefined} onClick={()=>onSelectTab(id)}>
                    {['Overview','Swap','Bridge','xStocks','Agent'][i]}
                  </button>)}
              </div>
            )
            const Icon = item.icon
            const active = currentTab === item.id || (item.id==='defi' && ['bridge','swap','xstocks'].includes(currentTab))
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  width: '100%',
                  minHeight: 44,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: active ? '1px solid var(--border-strong)' : '1.5px solid transparent',
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? 'var(--on-primary)' : 'var(--ink2)',
                  fontWeight: active ? 700 : 600,
                  fontSize: 14,
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background .14s ease',
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    style={{
                      background: active ? '#181715' : 'var(--accent-subtle)',
                      color: active ? '#f7f5ee' : '#181715',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 99,
                      padding: '1px 7px',
                      fontSize: 12,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Sidebar Bottom: Role Switch & Mode Card */}
        <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
          <button
            type="button"
            onClick={openRequesterWorkspace}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1.5px solid var(--line)',
              background: 'var(--card)',
              color: 'var(--ink)',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <FileText size={15} />
            <span style={{ flex: 1 }}>
              Apply for funding
            </span>
          </button>

          <button
            type="button"
            onClick={openRequesterWorkspace}
            title="Switch between Donor and Requester workspaces"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              width: '100%',
              padding: '10px 11px',
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              boxShadow: 'var(--shadow-sm)',
              color: 'var(--ink)',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'var(--accent-subtle)',
                border: '1px solid var(--border-strong)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                fontSize: 14,
                flexShrink: 0,
              }}
            >
              D
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>
                Donor
              </b>
              <small style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)' }}>
                Ink Mainnet
              </small>
            </span>
            <ChevronsUpDown size={15} color="var(--text-secondary)" />
          </button>
        </div>
      </aside>}

      {/* ── Right Workspace ─────────────────────────────────────────────────── */}
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Topbar */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            height: 68,
            padding: '0 clamp(24px, 3.5vw, 48px)',
            borderBottom: '1.5px solid var(--line)',
            background: 'var(--bg)',
            position: 'sticky',
            top: 0,
            zIndex: 15,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {role === 'requester' && (
              <button type="button" aria-label="GoodBurn home" onClick={() => onSelectTab('home')}
                style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: 0, border: 0, background: 'transparent' }}>
                <GoodBurnLogo />
              </button>
            )}
            {!isConnected && <span>Ink Mainnet</span>}

            {isConnected && (
              <button
                type="button"
                onClick={() => { if (isWrongChain) onSwitchChain(INK_MAINNET_CHAIN_ID) }}
                style={{
                  padding: '5px 12px',
                  borderRadius: 99,
                  border: isMainnet ? '1px solid var(--border-strong)' : '1px solid var(--rose)',
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: isMainnet ? 'var(--card)' : 'rgba(255,107,139,.12)',
                  color: isMainnet ? 'var(--ink)' : 'var(--rose)',
                  cursor: isMainnet ? 'default' : 'pointer',
                }}
              >
                {isMainnet ? 'Ink Mainnet' : 'Switch to Ink Mainnet'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {role === 'requester' && (
              <button type="button" onClick={() => onSelectTab('defi')}
                style={{display:'flex', alignItems:'center', gap:6, fontWeight:700, padding:'8px 12px'}}>
                <ArrowLeftRight size={16}/> DeFi
              </button>
            )}
            <DocsDropdown />
            {role === 'donor' && (
              <button
                type="button"
                onClick={() => onSelectTab('donations')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-sm)',
                  borderRadius: 99,
                  padding: '7px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                }}
              >
                <Wallet size={15} color="var(--primary)" />
                <span>{address ? `${usdcDisplay} USDC` : 'Wallet'}</span>
              </button>
            )}
            <button type="button" aria-label="Profile" aria-haspopup="dialog" onClick={onOpenProfile} className="profile-trigger">
              <User size={17}/><span>Profile</span>
            </button>
            {accountMenu}
          </div>
        </header>

        {/* Main Content */}
        <div
          className={currentTab === 'swipe' && role === 'donor' ? 'gb-discover-main flex-1 flex flex-col' : 'flex-1 flex flex-col'}
        >
          {currentTab === 'swipe' && role === 'donor' && (
            <DiscoverCrowd celebrations={discoverCelebrations} paused={discoverCelebrationPaused} />
          )}
          <main
            style={{
              width: 'min(100%, 1240px)',
              margin: '0 auto',
              padding: '22px clamp(20px, 3vw, 36px) 36px',
              flex: 1,
            }}
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  )
}
