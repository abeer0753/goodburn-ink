import {useEffect,useState} from 'react'
import {networks} from './assets'

type Transfer = {hash:string;from:number;to:number;tool:string}
export function useBridgeTracking(address?:string){
  const key=address?'goodburn.bridge.'+address.toLowerCase():''
  const [, refresh]=useState(0)
  const [memory,setMemory]=useState<{key:string;transfer:Transfer}>()
  const [result,setResult]=useState<{hash:string;label:string;done:boolean}>()
  function read():Transfer|undefined {
    if(!key)return
    try{
      const item=JSON.parse(localStorage.getItem(key)??'null') as Transfer|null
      if(item && /^0x[\da-f]{64}$/i.test(item.hash) && [item.from,item.to].every(id=>networks.some(n=>n.id===id))
        && item.from!==item.to && /^[\w-]+$/.test(item.tool))return item
    }catch{}
    return memory?.key===key?memory.transfer:undefined
  }
  const transfer=read()
  const hash=transfer?.hash
  const status=result?.hash===hash?result:undefined
  function record(item:Transfer){
    if(!key)return
    setMemory({key,transfer:item})
    try{localStorage.setItem(key,JSON.stringify(item))}catch{}
  }
  useEffect(()=>{
    if(!transfer)return
    const {hash,from,to,tool}=transfer
    const controller=new AbortController()
    let timer:ReturnType<typeof setTimeout>
    async function poll(){
      try{
        const {bridgeStatus}=await import('./routes')
        const data=await bridgeStatus(hash,from,to,tool,controller.signal)
        if(controller.signal.aborted)return
        setResult({hash,...data})
        if(data.done)return
      }catch{
        if(controller.signal.aborted)return
        setResult({hash,label:'Status temporarily unavailable. Check the source transaction.',done:false})
      }
      timer=setTimeout(poll,20000)
    }
    void poll()
    return ()=>{controller.abort();clearTimeout(timer)}
  },[key,hash,transfer?.from,transfer?.to,transfer?.tool])
  useEffect(()=>{
    const update=()=>refresh(value=>value+1)
    window.addEventListener('storage',update)
    return ()=>window.removeEventListener('storage',update)
  },[])
  return {transfer,status,record,blocked:!!transfer&&!status?.done,read}
}
