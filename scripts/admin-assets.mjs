import { cp, readFile, writeFile } from 'node:fs/promises'
const root = new URL('../scratch/admin-dist/', import.meta.url)
const index = new URL('index.html', root)
const html = await readFile(index, 'utf8')
await writeFile(index, html.replace('GoodBurn · Pay on Ink', 'GoodBurn · Ink Admin'))
await cp(new URL('../public/goodburn/brand/', import.meta.url), new URL('goodburn/brand/', root), {recursive:true})
