import assert from 'node:assert/strict'
import {rateImpact, impactLabel} from '../src/defi/swapImpact'

assert.equal(rateImpact(1000n,990n,100n,100n),1)
assert.equal(rateImpact(1000n,1010n,100n,100n),-1)
assert.equal(rateImpact(1000n,1000n,100n,100n),0)
assert.equal(rateImpact(1001n,2002n,100n,200n),0)
assert.equal(impactLabel(rateImpact(10n,10n,1n,0n)),'Unavailable')
assert.equal(impactLabel(-1),'1.00% better')
assert.equal(rateImpact(10n**24n,990000n,10n**23n,100000n),1)
console.log('Swap impact tests passed')
