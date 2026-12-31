import assert from 'node:assert/strict'
import worker from '../workers/api'

async function test() {
  const request = (prompt: string, response: string, success = true) =>
    worker.fetch(new Request('https://goodburn.example/api/agent/plan', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ prompt }),
    }), {
      AI: { run: async () => ({response}) },
      ABUSE_LIMIT: { limit: async () => ({success}) },
    } as unknown as Parameters<typeof worker.fetch>[1], {} as Parameters<typeof worker.fetch>[2])

  const valid = await request('Rent due soon', '{"category":"Rent","urgent":true,"amount":50}')
  assert.deepEqual(await valid.json(), {category:'Rent',urgent:true})
  assert.equal((await request('','{}')).status,400)
  assert.equal((await request('Rent','{}',false)).status,429)
  assert.equal((await request('Rent','{"category":"Bad","urgent":true}')).status,502)
  assert.equal((await request('Rent','not JSON')).status,502)
  console.log('Worker AI input, rate limit and output filtering passed with mock bindings')
}
void test()
