// Compare output per input unit in raw token units. Decimals cancel for the same pair.
export function rateImpact(input: bigint, output: bigint, sampleIn: bigint, sampleOut: bigint) {
  if (input <= sampleIn || sampleIn <= 0n || sampleOut <= 0n || output <= 0n) return undefined
  const reference = input * sampleOut
  return Number((reference - output * sampleIn) * 1000000n / reference) / 10000
}

export function impactLabel(value?: number) {
  if (value === undefined) return 'Unavailable'
  if (Math.abs(value) < 0.01) return '<0.01%'
  return Math.abs(value).toFixed(2) + (value < 0 ? '% better' : '%')
}
