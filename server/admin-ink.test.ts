import assert from 'node:assert/strict'
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts'
import api from '../workers/api'
import admin from '../workers/admin'

async function check(){
  const host='ink-admin.example'
  const account=privateKeyToAccount(generatePrivateKey())
  const nonces=new Map<string,number>()
  const env={
    ADMIN_HOST:host, ADMIN_WALLETS:account.address, ADMIN_JWT_SECRET:crypto.randomUUID(),
    DB:{prepare(sql:string){
      return {async all(){return {results:[]}},bind(...args:any[]){
        return {
          async run(){
            if(sql.startsWith('INSERT INTO admin_nonces'))nonces.set(args[0],args[1])
            return {meta:{changes:sql.includes('WHERE nonce') && nonces.delete(args[0])?1:0}}
          },
          async first(){return nonces.has(args[0])?{expires_at:nonces.get(args[0])}:null},
          async all(){return {results:[]}}
        }
      }}
    }}
  } as unknown as Parameters<typeof api.fetch>[1]
  const ctx={} as Parameters<typeof api.fetch>[2]
  const req=(path:string,options?:RequestInit)=>new Request('https://'+host+'/api/admin/'+path,options)
  assert.equal((await admin.fetch(req('requests'),env as Parameters<typeof admin.fetch>[1],ctx)).status,403)
  assert.equal((await api.fetch(req('requests'),{...env,ADMIN_HOST:undefined},ctx)).status,404)
  assert.equal((await api.fetch(req('requests'),env,ctx)).status,401)
  const challenge=await (await api.fetch(req('nonce'),env,ctx)).json() as {message:string,nonce:string}
  assert.ok(challenge.message.includes(host))
  const signature=await account.signMessage({message:challenge.message})
  const login=(address:string)=>api.fetch(req('login',{method:'POST',body:JSON.stringify({address,signature,nonce:challenge.nonce})}),env,ctx)
  assert.equal((await login('0x1111111111111111111111111111111111111111')).status,403)
  const ok=await login(account.address)
  assert.equal(ok.status,200)
  const {token}=await ok.json() as {token:string}
  assert.equal((await login(account.address)).status,401)
  const read=()=>req('requests',{headers:{Authorization:'Bearer '+token}})
  assert.equal((await api.fetch(read(),env,ctx)).status,200)
  assert.equal((await api.fetch(read(),{...env,ADMIN_WALLETS:''},ctx)).status,401)
  console.log('Admin host, Access gate, wallet allowlist, signed login, nonce reuse and revocation passed')
}
check().catch(e=>{console.error(e);process.exitCode=1})
