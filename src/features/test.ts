import { U } from '../utgave'
// Julebrustest: ren logikk for runder, avstemning og statistikk. Ingen nettverk eller DOM her.
// Tilstanden kommer fra Supabase-funksjonen tavla_brus_hent (se supabase/julebrustest.sql).

export interface Deltaker {
  id: number
  navn: string
  aktiv: boolean
  telefon?: boolean // false: verten stemmer for deltakeren
  med?: boolean // false: tatt bort av verten (f.eks. i del 2); karakterene telles ikke med
}

export interface Stemme {
  d: number // deltaker-id
  k: number // karakter 1–10
}

export interface Runde {
  nr: number
  avslort: boolean
  navn: string | null // skjult (null) til testen er avsluttet
  stemt: number[] // hvem som har stemt (alltid synlig)
  stemmer: Stemme[] | null // karakterene (først når runden er avslørt)
  tid?: string // når brusen ble servert (ISO-tid)
  bilde?: number | null // versjon av logobildet (bare for avslørte runder med bilde)
}

export interface Tilstand {
  kode: string
  versjon: number
  meg: number | null
  deltakere: Deltaker[]
  runder: Runde[]
  mine: Record<string, number>
  start?: string // når testen ble startet (ISO-tid)
  avsluttet?: string | null // satt når verten har avsluttet testen
  type?: string // utgaven (brus, ol, akevitt …)
}

export interface BrusResultat {
  nr: number
  navn: string
  snitt: number
  antall: number
  lavest: number
  hoyest: number
  spredning: number // standardavvik
}

export interface Dommer {
  id: number
  navn: string
  antall: number
  snitt: number
  favoritt: string | null // brusen dommeren ga høyest karakter
  avvik: number // gjennomsnittlig avstand fra fellesskapets snitt
}

export interface Hoydepunkt {
  ikon: string
  tittel: string
  tekst: string
}

export const KODE_MONSTER = /^[A-Z]{4}$/

export function rensKode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
}

export function rensNavn(s: string, maks = 20): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, maks)
}

export function aktivRunde(t: Tilstand): Runde | null {
  const siste = t.runder[t.runder.length - 1]
  return siste && !siste.avslort ? siste : null
}

export function sisteAvslorte(t: Tilstand): Runde | null {
  for (let i = t.runder.length - 1; i >= 0; i--) if (t.runder[i].avslort) return t.runder[i]
  return null
}

export function aktiveDeltakere(t: Tilstand): Deltaker[] {
  return t.deltakere.filter((d) => d.aktiv && erMed(d))
}

/** Med i testen (ikke tatt bort av verten). Eldre tilstander uten feltet regnes som med. */
export function erMed(d: Deltaker): boolean {
  return d.med !== false
}

/**
 * Hvilke endringer som trengs for at akkurat de valgte er med (del 2).
 * Gir id-ene som skal tas bort og id-ene som skal tas med igjen.
 */
export function endringerForDel2(deltakere: Deltaker[], valgt: Set<number>): { bort: number[]; tilbake: number[] } {
  return {
    bort: deltakere.filter((d) => erMed(d) && !valgt.has(d.id)).map((d) => d.id),
    tilbake: deltakere.filter((d) => !erMed(d) && valgt.has(d.id)).map((d) => d.id),
  }
}

/** Aktive deltakere som ikke har stemt i runden som pågår. */
export function venterPaa(t: Tilstand): Deltaker[] {
  const r = aktivRunde(t)
  if (!r) return []
  const stemt = new Set(r.stemt)
  return aktiveDeltakere(t).filter((d) => !stemt.has(d.id))
}

export function snitt(tall: number[]): number {
  return tall.length ? tall.reduce((a, b) => a + b, 0) / tall.length : 0
}

function standardavvik(tall: number[]): number {
  if (tall.length < 2) return 0
  const m = snitt(tall)
  return Math.sqrt(snitt(tall.map((x) => (x - m) ** 2)))
}

export function formatSnitt(x: number): string {
  return x.toFixed(1).replace('.', ',')
}

export function brusNavn(r: Runde): string {
  return r.navn ?? `${U().stor} ${r.nr}`
}

/** Avslørte brus sortert fra best til dårligst (likt snitt: flest stemmer, så lavest nr). */
export function toppliste(t: Tilstand): BrusResultat[] {
  return t.runder
    .filter((r) => r.avslort && r.stemmer && r.stemmer.length > 0)
    .map((r) => {
      const k = r.stemmer!.map((s) => s.k)
      return {
        nr: r.nr,
        navn: brusNavn(r),
        snitt: snitt(k),
        antall: k.length,
        lavest: Math.min(...k),
        hoyest: Math.max(...k),
        spredning: standardavvik(k),
      }
    })
    .sort((a, b) => b.snitt - a.snitt || b.antall - a.antall || a.nr - b.nr)
}

export function dommere(t: Tilstand): Dommer[] {
  const avslorte = t.runder.filter((r) => r.avslort && r.stemmer && r.stemmer.length > 0)
  const rundesnitt = new Map(avslorte.map((r) => [r.nr, snitt(r.stemmer!.map((s) => s.k))]))
  return t.deltakere
    .map((d) => {
      const mine = avslorte.flatMap((r) => r.stemmer!.filter((s) => s.d === d.id).map((s) => ({ r, k: s.k })))
      let favoritt: string | null = null
      let best = -1
      for (const m of mine) {
        if (m.k > best) {
          best = m.k
          favoritt = brusNavn(m.r)
        }
      }
      return {
        id: d.id,
        navn: d.navn,
        antall: mine.length,
        snitt: snitt(mine.map((m) => m.k)),
        favoritt,
        avvik: snitt(mine.map((m) => Math.abs(m.k - (rundesnitt.get(m.r.nr) ?? m.k)))),
      }
    })
    .filter((d) => d.antall > 0)
}

/** Hvor mange ganger hver karakter (1–10) er gitt i avslørte runder. Indeks 0 = karakter 1. */
export function fordeling(t: Tilstand): number[] {
  const ut = Array(10).fill(0)
  for (const r of t.runder) if (r.avslort) for (const s of r.stemmer ?? []) ut[s.k - 1]++
  return ut
}

/** Morsomme utmerkelser til statistikksiden. Tomt til minst én brus er avslørt. */
export function hoydepunkter(t: Tilstand): Hoydepunkt[] {
  const liste = toppliste(t)
  const dom = dommere(t)
  const ut: Hoydepunkt[] = []
  if (liste.length === 0) return ut
  const vinner = liste[0]
  ut.push({ ikon: '👑', tittel: `${U().kort}mester`, tekst: `${vinner.navn} leder med ${formatSnitt(vinner.snitt)} i snitt` })
  if (liste.length >= 2) {
    const bunn = liste[liste.length - 1]
    ut.push({ ikon: '🥶', tittel: 'Kald skulder', tekst: `${bunn.navn} fikk bare ${formatSnitt(bunn.snitt)}` })
    const splitt = [...liste].sort((a, b) => b.spredning - a.spredning)[0]
    if (splitt.spredning >= 1.5) {
      ut.push({ ikon: '⚡', tittel: 'Splittet familien', tekst: `${splitt.navn}: fra ${splitt.lavest} til ${splitt.hoyest}` })
    }
  }
  const enig = liste.find((b) => b.antall >= 2 && b.lavest === b.hoyest)
  if (enig) ut.push({ ikon: '🤝', tittel: 'Helt enige', tekst: `Alle ga ${enig.navn} karakteren ${enig.lavest}` })
  if (dom.length >= 2) {
    const etterSnitt = [...dom].sort((a, b) => a.snitt - b.snitt)
    const streng = etterSnitt[0]
    const raus = etterSnitt[etterSnitt.length - 1]
    if (raus.snitt - streng.snitt >= 0.5) {
      ut.push({ ikon: '🧐', tittel: 'Strengeste dommer', tekst: `${streng.navn} gir ${formatSnitt(streng.snitt)} i snitt` })
      ut.push({ ikon: '🎅', tittel: 'Rauseste dommer', tekst: `${raus.navn} gir ${formatSnitt(raus.snitt)} i snitt` })
    }
    const kandidater = dom.filter((d) => d.antall >= 2)
    if (kandidater.length >= 2) {
      const smak = [...kandidater].sort((a, b) => a.avvik - b.avvik)[0]
      const rebell = [...kandidater].sort((a, b) => b.avvik - a.avvik)[0]
      ut.push({ ikon: '🎯', tittel: 'Familiens smaksdommer', tekst: `${smak.navn} treffer fellesskapet best` })
      if (rebell.id !== smak.id && rebell.avvik >= 1) {
        ut.push({ ikon: '🦄', tittel: 'Egen smak', tekst: `${rebell.navn} er minst enig med resten` })
      }
    }
  }
  return ut
}

/** Karakteren én deltaker ga i en avslørt runde. */
export function karakterFra(r: Runde, id: number): number | null {
  return r.stemmer?.find((s) => s.d === id)?.k ?? null
}

/** Farge for en karakter: rød (1) → gull (5–6) → grønn (10). */
export function karakterFarge(k: number): string {
  const farger = ['#c62839', '#d6402f', '#e05a2a', '#e8792a', '#efa531', '#f2c14e', '#c9c94a', '#94c450', '#5fbf5f', '#2fb36b']
  return farger[Math.min(10, Math.max(1, Math.round(k))) - 1]
}
