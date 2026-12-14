// Tolker adressen: /, /brus, /brus/tv, /brus/KODE, /brus/KODE/tv (store eller små bokstaver i koden).
export interface Rute {
  type: string | null
  kode: string
  tv: boolean
}

export function rute(sti: string): Rute {
  const deler = sti.split('/').filter(Boolean).map((d) => decodeURIComponent(d))
  if (!deler.length) return { type: null, kode: '', tv: false }
  const [type, ...rest] = deler
  const tv = rest[rest.length - 1]?.toLowerCase() === 'tv'
  const kode = (tv ? rest.slice(0, -1) : rest)[0] ?? ''
  return { type: type.toLowerCase(), kode: kode.toUpperCase(), tv }
}
