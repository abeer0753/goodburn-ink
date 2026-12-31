export type WelcomeRole = 'donor' | 'requester'
export type WelcomeTargetTab = 'home' | 'swipe' | 'upload'
export type WelcomeRoute = { role: WelcomeRole; targetTab: WelcomeTargetTab }

const ROUTES: Record<string, WelcomeRoute> = {
  '#home': { role: 'donor', targetTab: 'home' },
  '#swipe': { role: 'donor', targetTab: 'swipe' },
  '#upload': { role: 'requester', targetTab: 'upload' },
  '#request': { role: 'requester', targetTab: 'home' },
}

export function welcomeRouteForHref(href: string | null | undefined): WelcomeRoute | null {
  if (!href || !Object.prototype.hasOwnProperty.call(ROUTES, href)) return null
  return ROUTES[href]
}
