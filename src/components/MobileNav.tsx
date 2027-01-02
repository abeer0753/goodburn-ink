import { Compass, Trophy, HeartHandshake, LayoutGrid, ArrowLeftRight, User } from 'lucide-react'
import type { Tab } from '../types'

interface MobileNavProps {
  currentTab: Tab
  onSelectTab: (tab: Tab) => void
  profileOpen: boolean
  onOpenProfile: () => void
  contained?: boolean
}

export function MobileNav({
  currentTab,
  onSelectTab,
  profileOpen,
  onOpenProfile,
  contained = false,
}: MobileNavProps) {
  function handleTabClick(tab: Tab) {
    if ('vibrate' in navigator) {
      try { navigator.vibrate(10) } catch {}
    }
    onSelectTab(tab)

  }

  return (
      <nav
        className={contained ? 'sticky bottom-0 left-0 right-0 z-40 border-t sm:relative sm:mt-auto' : 'fixed bottom-0 left-0 right-0 z-40 border-t'}
        style={{
          background: 'var(--card)',
          borderColor: 'var(--line)',
          borderTopWidth: '1.5px',
          paddingBottom: contained ? '0px' : 'env(safe-area-inset-bottom, 0px)',
        }}
        aria-label="Navigation Dock"
      >
        <div style={{
          maxWidth: 520,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          gap: 4,
          height: 54,
          padding: '6px 8px',
        }}>
          {[
            { id: 'swipe' as Tab, label: 'Discover', icon: Compass, badge: 0 },
            { id: 'explore' as Tab, label: 'Explore', icon: LayoutGrid, badge: 0 },
            { id: 'defi' as Tab, label: 'DeFi', icon: ArrowLeftRight, badge: 0 },
            { id: 'donations' as Tab, label: 'Donations', icon: HeartHandshake, badge: 0 },
            { id: 'leaderboard' as Tab, label: 'Ranks', icon: Trophy, badge: 0 },
          ].map(({ id, label, icon: Icon, badge }) => {
            const active = !profileOpen && (currentTab === id || (id === 'defi' && ['bridge','swap','xstocks','agent'].includes(currentTab)))
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabClick(id)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className="mobile-dock-item"
              >
                <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                  {badge > 0 && !active && (
                    <span style={{
                      position: 'absolute', top: -5, right: -8,
                      background: 'var(--primary)', color: 'var(--on-primary)',
                      border: '1px solid var(--border-strong)',
                      fontSize: 9, fontWeight: 800, padding: '0 4px',
                      borderRadius: 99, minWidth: 14, textAlign: 'center',
                      fontVariantNumeric: 'tabular-nums',
                    }}>
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </button>
            )
          })}

          <button type="button" onClick={onOpenProfile} aria-label="Profile" aria-haspopup="dialog" aria-expanded={profileOpen} className="mobile-dock-item">
            <User size={18} strokeWidth={1.75} />
            <span>Profile</span>
          </button>
        </div>
      </nav>
  )
}
