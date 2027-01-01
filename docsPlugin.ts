import type {Plugin} from 'vite'
import {pages,url,markdown} from './src/docsData'
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export function documentation():Plugin{
 const origin=process.env.DOCS_ORIGIN||'https://goodburn-ink.goodburn-app.workers.dev'
 const list='# GoodBurn on Ink\n\n'+pages.map(([,id,title,lead])=>'- ['+title+']('+origin+url(id)+'): '+lead).join('\n')
 return {name:'goodburn-docs',
 configureServer(server){
 server.middlewares.use('/llms.txt',(_,res)=>{res.setHeader('Content-Type','text/plain; charset=utf-8');res.end(list)})
 },
 generateBundle:{order:'post',handler(_,bundle){
 const html=bundle['index.html']
 if(!html||html.type!=='asset')throw Error('Missing app HTML')
 const emit=(fileName:string,source:string)=>this.emitFile({type:'asset',fileName,source})
 emit('llms.txt',list)
 emit('sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+pages.map(([,id])=>'<url><loc>'+origin+url(id)+'</loc></url>').join('')+'</urlset>')
 for(const g of pages){
 const [,id,title,lead]=g
 const path=url(id).slice(1)
 const name=escape(title)+' · GoodBurn Docs'
 const canonical=origin+url(id)
 const head=`<title>${name}</title><link rel="canonical" href="${canonical}"><meta name="description" content="${escape(lead)}"><meta property="og:title" content="${name}"><meta property="og:description" content="${escape(lead)}"><meta property="og:url" content="${canonical}"><meta property="og:type" content="article">`
 emit(path+'index.html',String(html.source).replace(/<title>.*?<\/title>/,head).replace('<div id="root"></div>',()=>'<div id="root"><article><h1>'+escape(title)+'</h1><pre style="white-space:pre-wrap">'+escape(markdown(g).split('\n').slice(2).join('\n'))+'</pre><a href="/docs/">Documentation</a></article></div>'))
 emit(path+'index.md',markdown(g))
 }
 }}}
}
