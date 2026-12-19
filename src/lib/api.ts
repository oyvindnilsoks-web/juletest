// Nettverk og lokal lagring for juletestene. Serverlogikken ligger i supabase/schema.sql.
// Fornavnene lagres i Supabase (EU) etter Øyvinds ønske, og testen slettes etter 90 dager uten bruk.
import type { Tilstand } from '../features/test'
import { U } from '../utgave'

const SUPABASE_URL = 'https://ifsjiuyfblsfozmvdett.supabase.co'
const SUPABASE_KEY = 'sb_publishable_9Eos2KhmOqSL8-LJs8Yxgw_MCPRHTU-' // offentlig nøkkel (med vilje; sikkerhet = RLS + funksjoner)

export interface Svar {
  ok: boolean
  feil?: string
  [nokkel: string]: unknown
}

async function rpc<T extends Svar>(navn: string, args: Record<string, unknown>): Promise<T> {
  const svar = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${navn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!svar.ok) throw new Error(`Serverfeil ${svar.status}`)
  return (await svar.json()) as T
}

export const opprettTest = (navn: string, passord: string, type: string) =>
  rpc<Svar & { kode: string; vert: string; id: number; token: string }>('tavla_brus_opprett', { p_navn: navn, p_passord: passord, p_type: type })

/** fortsett: navnet finnes fra før (del 2 på en ny telefon), fortsett som den deltakeren. */
export const bliMed = (kode: string, navn: string, fortsett = false) =>
  rpc<Svar & { id: number; token: string; navn?: string }>('tavla_brus_bli_med', { p_kode: kode, p_navn: navn, p_fortsett: fortsett })

/** Åpne en tidligere test som vert (del 2), også fra en annen telefon. Krever passordet verten valgte. */
export const taOver = (kode: string, navn: string, passord: string) =>
  rpc<Svar & { kode: string; vert: string; id: number; token: string; navn: string }>('tavla_brus_ta_over', { p_kode: kode, p_navn: navn, p_passord: passord })

export interface TidligereTest {
  kode: string
  opprettet: string
  oppdatert: string
  avsluttet: boolean
  vert: string | null
  deltakere: number
  runder: number
  vinner: { navn: string; snitt: number } | null
  type?: string
}

/** Vertens egne tester de siste 90 dagene, med navnet og passordet verten valgte (ingen kode trengs). */
export const tidligereTester = (navn: string, passord: string, type: string | null) =>
  rpc<Svar & { tester?: TidligereTest[] }>('tavla_brus_tidligere', { p_navn: navn, p_passord: passord, p_type: type })

export interface Statistikk extends Svar {
  type: string | null
  tester: number
  deltakere: number
  smakt: number
  karakterer: number
  snitt: number | null
  topp: { type: string; navn: string; snitt: number; antall: number; tester: number }[]
  typer?: { type: string; navn: string; tester: number; karakterer: number }[]
}

/** Anonym statistikk over alle avsluttede tester (type = null gir alle typene samlet). */
export const statistikk = (type: string | null) => rpc<Statistikk>('tavla_juletest_statistikk', { p_type: type })

export type HentSvar = (Svar & { uendret: true; versjon: number }) | (Svar & Tilstand & { uendret?: undefined })

export const hentTest = (kode: string, versjon: number, token: string | null) =>
  rpc<HentSvar>('tavla_brus_hent', { p_kode: kode, p_versjon: versjon, p_token: token })

export const hentSkjult = (kode: string, vert: string) =>
  rpc<Svar & { skjult: Record<string, string> | null; uten_telefon: Record<string, number> }>('tavla_brus_vert', { p_kode: kode, p_vert: vert })

export const nyRunde = (kode: string, vert: string, navn: string) =>
  rpc<Svar & { nr: number }>('tavla_brus_ny_runde', { p_kode: kode, p_vert: vert, p_navn: navn })

export const stem = (kode: string, token: string, nr: number, karakter: number) =>
  rpc<Svar>('tavla_brus_stem', { p_kode: kode, p_token: token, p_nr: nr, p_karakter: karakter })

/** Verten legger til en deltaker uten telefon. */
export const vertLeggTil = (kode: string, vert: string, navn: string) =>
  rpc<Svar & { id: number }>('tavla_brus_vert_legg_til', { p_kode: kode, p_vert: vert, p_navn: navn })

/** Verten setter eller retter en karakter for en deltaker (null fjerner den). */
export const vertStem = (kode: string, vert: string, id: number, nr: number, karakter: number | null) =>
  rpc<Svar>('tavla_brus_vert_stem', { p_kode: kode, p_vert: vert, p_id: id, p_nr: nr, p_karakter: karakter })

export const avslor = (kode: string, vert: string) => rpc<Svar>('tavla_brus_avslor', { p_kode: kode, p_vert: vert })

/** Verten avslutter testen (alle ser sluttresultatet) eller åpner den igjen. */
export const avslutt = (kode: string, vert: string, avslutt: boolean) =>
  rpc<Svar>('tavla_brus_avslutt', { p_kode: kode, p_vert: vert, p_avslutt: avslutt })

// ---- Bruslista og logobilder (bare verten ser lista; bildet vises for alle når brusen er avslørt) ----

export interface Sort {
  id: number
  navn: string
  bilde: string | null
  servert: number[]
}

export const sorter = (kode: string, vert: string) => rpc<Svar & { sorter: Sort[] }>('tavla_brus_sorter', { p_kode: kode, p_vert: vert })

/** id null = ny brus. bilde: ny data-URL (eller null = behold), fjernBilde: ta bort bildet. */
export const lagreSort = (kode: string, vert: string, id: number | null, navn: string, bilde: string | null = null, fjernBilde = false) =>
  rpc<Svar & { id: number }>('tavla_brus_lagre_sort', { p_kode: kode, p_vert: vert, p_id: id, p_navn: navn, p_bilde: bilde, p_fjern_bilde: fjernBilde })

export const slettSort = (kode: string, vert: string, id: number) => rpc<Svar>('tavla_brus_slett_sort', { p_kode: kode, p_vert: vert, p_id: id })

const bildeLager = new Map<string, Promise<string | null>>()

/** Logobildet til en avslørt runde (hurtiglagret per versjon, så det hentes bare én gang). */
export function hentBilde(kode: string, nr: number, versjon: number): Promise<string | null> {
  const nokkel = `${kode}/${nr}/${versjon}`
  let p = bildeLager.get(nokkel)
  if (!p) {
    p = rpc<Svar & { bilde: string | null }>('tavla_brus_bilde', { p_kode: kode, p_nr: nr, p_vert: null })
      .then((s) => (s.ok ? s.bilde : null))
      .catch(() => {
        bildeLager.delete(nokkel)
        return null
      })
    bildeLager.set(nokkel, p)
  }
  return p
}

/** Krymper et bilde fra kameraet til en liten JPEG-data-URL (maks ca. 300 kB) som kan lagres i databasen. */
export async function krympBilde(fil: File, maks = 720): Promise<string> {
  const url = URL.createObjectURL(fil)
  try {
    const img = await new Promise<HTMLImageElement>((ok, feil) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => feil(new Error('bilde'))
      i.src = url
    })
    let side = maks
    for (let forsok = 0; forsok < 4; forsok++) {
      const skala = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * skala))
      c.height = Math.max(1, Math.round(img.naturalHeight * skala))
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const data = c.toDataURL('image/jpeg', 0.8 - forsok * 0.1)
      if (data.length <= 380000) return data
      side = Math.round(side * 0.75)
    }
    throw new Error('for_stort')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const settAktiv = (kode: string, vert: string, id: number, aktiv: boolean) =>
  rpc<Svar>('tavla_brus_sett_aktiv', { p_kode: kode, p_vert: vert, p_id: id, p_aktiv: aktiv })

/** Ta en deltaker bort fra testen (med = false) eller med igjen. Bortetatte telles ikke med i snittet. */
export const settMed = (kode: string, vert: string, id: number, med: boolean) =>
  rpc<Svar>('tavla_brus_sett_med', { p_kode: kode, p_vert: vert, p_id: id, p_med: med })

// ---- Lokal lagring: hvem jeg er i hver test ----

export interface MinPlass {
  id: number
  token: string
  navn: string
  vert?: string
}

const lagerNokkel = () => `juletest.${U().type}`

function lesAlle(): Record<string, MinPlass & { tid: number }> {
  try {
    const data = JSON.parse(localStorage.getItem(lagerNokkel()) ?? '{}')
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

export function minPlass(kode: string): MinPlass | null {
  return lesAlle()[kode] ?? null
}

export function lagrePlass(kode: string, plass: MinPlass) {
  const alle = lesAlle()
  alle[kode] = { ...plass, tid: Date.now() }
  // Behold de ti siste testene.
  const nyeste = Object.entries(alle)
    .sort((a, b) => b[1].tid - a[1].tid)
    .slice(0, 10)
  try {
    localStorage.setItem(lagerNokkel(), JSON.stringify(Object.fromEntries(nyeste)))
  } catch {
    /* privat modus: testen virker likevel til fanen lukkes */
  }
}

export function glemPlass(kode: string) {
  const alle = lesAlle()
  delete alle[kode]
  try {
    localStorage.setItem(lagerNokkel(), JSON.stringify(alle))
  } catch {
    /* ignorer */
  }
}

/** Testene jeg har vært med i, nyeste først. */
export function mineTester(): { kode: string; navn: string; vert: boolean; tid: number }[] {
  return Object.entries(lesAlle())
    .map(([kode, p]) => ({ kode, navn: p.navn, vert: !!p.vert, tid: p.tid }))
    .sort((a, b) => b.tid - a.tid)
}
