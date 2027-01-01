import './ink-brand.css'

export function InkMark({ avatar = false }: { avatar?: boolean }) {
  const size = avatar ? 20 : 16
  return <img className="ink-mark" alt="" width={size} height={size}
    src={avatar ? '/ink/ink-avatar-purple.svg' : '/ink/ink-mark-purple.svg'} />
}

export function InkLogo() {
  return <img className="ink-wordmark" alt="Ink" width="58" height="20" src="/ink/ink-logo-black.svg" />
}
