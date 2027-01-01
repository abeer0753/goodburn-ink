/*
 *  GoodBurn — Community bill relief on Ink Mainnet
 */

import './tracing'
if (import.meta.env.DEV) void import('./console-capture')

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConnectKitProvider } from 'connectkit'
import { Toaster } from 'sonner'
import { MotionConfig } from 'framer-motion'
import { config } from './config'
import { lazy, Suspense } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'

const App = import.meta.env.MODE === 'ink-admin' ? lazy(() => import('./AdminApp'))
  : /^\/docs(?:\/|$)/.test(location.pathname) ? lazy(() => import('./Docs'))
  : lazy(() => import('./App'))
const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <WagmiProvider config={config} reconnectOnMount={false}>
        <QueryClientProvider client={queryClient}>
          <ConnectKitProvider>
            <MotionConfig reducedMotion="user">
              <Suspense fallback={null}><App /></Suspense>
            </MotionConfig>
            <Toaster position="top-center" />
          </ConnectKitProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ErrorBoundary>
  </StrictMode>,
)

