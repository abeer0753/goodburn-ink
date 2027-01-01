import { BookOpen } from 'lucide-react'

export function DocsDropdown() {
  return <a href="/docs" style={{display:'inline-flex',alignItems:'center',gap:6,height:34,padding:'0 12px',borderRadius:99,border:'1px solid var(--line)',color:'var(--ink)',fontSize:13,fontWeight:600,textDecoration:'none'}}>
    <BookOpen size={15}/> Docs
  </a>
}
