export const EXTERNAL_TREASURY = '0xc270303EA3bF1D6fE8ff62AA8D84e922B22Fa0Dc' as const

export function externalMetadataURI(row: {
  id: string
}): string {
  return `data:application/json,${encodeURIComponent(JSON.stringify({
    requestId: row.id,
  }))}`
}

export function validExternalContract(address: string | undefined): address is `0x${string}` {
  return Boolean(address && /^0x[0-9a-fA-F]{40}$/.test(address))
}
