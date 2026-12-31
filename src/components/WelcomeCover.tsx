import '@fontsource/archivo/latin-900.css'
import { useRef, useState, type ReactNode } from 'react'
import { revealInInk } from '../lib/pendulum/inkReveal'
import { PullCord } from 'pullcord'
import 'pullcord/pullcord.css'
import type { Tab } from '../types'
import { PendulumHero } from './PendulumHero'
import { welcomeRouteForHref } from '../welcome-routes'
import './welcome-pendulum.css'

export type ViewMode = 'mobile' | 'desktop'
export type UserRole = 'donor' | 'requester'

interface WelcomeCoverProps {
  appearance?: ReactNode
  onComplete: (opts: { role: UserRole; viewMode: ViewMode; targetTab?: Tab }) => void
}

const QUESTIONS = [
  { text: 'Rent due Friday?', link: '#request' },
  { text: 'Claude bill?', link: '#request' },
  { text: 'X Premium?', link: '#request' },
  { text: 'GTA V?', link: '#request' },
  { text: 'Tuition due?', link: '#request' },
  { text: 'DoorDash again?', link: '#request' },
  { text: 'Need groceries?', link: '#request' },
  { text: 'Spotify Premium?', link: '#request' },
  { text: 'Car repair?', link: '#request' },
  { text: 'Medical bill?', link: '#request' },
  { text: 'Dating bill?', link: '#request' },
]
const ANSWER = 'GoodBurn'
const LIGHT_COLORS = { bg: '#F4EFE6', ink: '#27202C', paper: '#B94734', tile: '#FFF8F1', bg2: '#27202C' }
const DARK_COLORS = { bg: '#171717', ink: '#C9A76B', paper: '#F4EFE6', tile: '#27202C', bg2: '#27202C' }
const FONT = '"Archivo", "Plus Jakarta Sans", system-ui, sans-serif'

export function WelcomeCover({ appearance, onComplete }: WelcomeCoverProps) {
  const [darkTheme, setDarkTheme] = useState(false)
  const entering = useRef(false)
  void appearance
  const navigate = (href: string, origin?: Pick<MouseEvent, 'clientX' | 'clientY'>) => {
    const route = welcomeRouteForHref(href)
    if (!route || entering.current) return
    entering.current = true
    revealInInk(origin, darkTheme, () => {
      onComplete({ role: route.role, viewMode: 'desktop', targetTab: route.targetTab })
    })
  }

  return (
    <main className={`welcome-pendulum${darkTheme ? ' welcome-pendulum--dark' : ''}`} style={{ background: darkTheme ? DARK_COLORS.bg : LIGHT_COLORS.bg, transition: 'background 520ms cubic-bezier(0.16, 1, 0.3, 1)' }} data-theme="light">
      <PullCord
        onPull={() => setDarkTheme(value => !value)}
        pulled={darkTheme}
        ariaLabel={darkTheme ? 'Switch to light theme' : 'Pull for dark theme'}
        config={{ gravity: 1350, damping: 0.93, stretchMax: 28, stretchToggle: 21 }}
      />

      <PendulumHero
        questions={QUESTIONS}
        answer={ANSWER}
        answerLink="#home"
        colors={darkTheme ? DARK_COLORS : LIGHT_COLORS}
        wipe={false}
        speed={1}
        tileScale={1.06}
        uppercase
        letters="GB"
        logo={darkTheme ? '/goodburn/brand/dark-symbol.svg' : '/goodburn/brand/light-symbol.svg'}
        font={FONT}
        tracking="-0.035em"
        onNavigate={navigate}
      >
        <footer className="ink-signature">
          <span>Built on</span>{' '}
          <strong>
            Ink
            <svg viewBox="0 0 66 13" aria-hidden="true">
              <path d="M1 9Q20 -1 55 3Q60 4 55 5Q25 5 2 11Q0 11 1 9Z" />
              <circle cx="63" cy="4.5" r="2" />
            </svg>
          </strong>
        </footer>
      </PendulumHero>
    </main>
  )
}
