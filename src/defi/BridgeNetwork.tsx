import { useRef } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { networks } from './assets'
import { chainLabel } from './bridge'

function ChainLogo({id, size}: {id: number; size: number}) {
  return <img src={'/networks/'+id+'.svg'} width={size} height={size} alt="" className="chain-logo" />
}

export function BridgeNetwork({id, reverse, choose}: {
  id: number
  reverse: boolean
  choose: (network: number) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = reverse ? 'Destination network' : 'Source network'
  return (
    <div style={{order:reverse ? 2 : 0}}>
      <small>{reverse ? 'To' : 'From'}</small>
      <button type="button" className="chain-choice" aria-haspopup="dialog"
        aria-label={title + ': ' + chainLabel(id)} onClick={() => {
          dialog.current?.showModal()
          dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
        }}>
        <ChainLogo id={id} size={20} />
        <span>{id===42161?'Arbitrum':chainLabel(id)}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      <dialog ref={dialog} aria-label={title} className="chain-menu"
        onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close()}}>
        <div>
          <header>
            {title}
            <button type="button" aria-label="Close networks" onClick={()=>dialog.current?.close()}><X size={18}/></button>
          </header>
          {networks.slice(1).map(({id:network})=>{
            return <button type="button" key={network} aria-pressed={id===network} onClick={()=>{
              dialog.current?.close()
              if (network!==id) choose(network)
            }}>
              <ChainLogo id={network} size={24} />
              {chainLabel(network)}
              {id===network && <Check size={17} aria-hidden />}
            </button>
          })}
        </div>
      </dialog>
    </div>
  )
}
