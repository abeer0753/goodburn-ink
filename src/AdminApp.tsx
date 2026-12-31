import { ConnectKitButton } from 'connectkit'
import { useAccount } from 'wagmi'
import { AdminTab } from './components/AdminTab'
import { GoodBurnLogo } from './components/GoodBurnLogo'
import { useAppearance } from './components/AppearanceSelect'
import { formatAddress } from './contract'

export default function AdminApp() {
  useAppearance()
  const { address } = useAccount()
  return (
    <main style={{maxWidth:1200, margin:'auto', padding:'20px 12px'}}>
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
        <GoodBurnLogo compact />
        <ConnectKitButton.Custom>
          {({show,isConnecting}) => <button onClick={show} style={{
            padding:'10px 16px',borderRadius:12,background:'var(--primary)',color:'var(--on-primary)',
            fontWeight:700,fontSize:14,cursor:'pointer'
          }}>{address ? formatAddress(address) : isConnecting ? 'Connecting…' : 'Connect Wallet'}</button>}
        </ConnectKitButton.Custom>
      </header>
      <AdminTab key={address || 'guest'} adminAddress={address} />
    </main>
  )
}
