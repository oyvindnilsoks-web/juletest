// Julebrustest: sluttresultatet når verten har avsluttet testen. Ren logikk, ingen nettverk eller DOM.
// Alt regnes ut fra avslørte runder, karakterene og tidspunktene fra tavla_brus_hent.
import { U } from '../utgave'
import { brusNavn, formatSnitt, snitt, type Hoydepunkt, type Runde, type Tilstand } from './test'

export interface BrusSlutt {
  plass: number // 1 = vinneren (delt plass ved helt likt snitt og antall)
  nr: number // rekkefølgen brusen ble servert i
  navn: string
  snitt: number
  median: number
  antall: number
  lavest: number
  hoyest: number
  spredning: number // standardavvik
  tiere: number
  enere: number
  karakterer: number[] // sortert fra høy til lav
}

export interface DommerSlutt {
  id: number
  navn: string
  antall: number
  snitt: number
  median: number
  hoyest: number
  lavest: number
  spenn: number // høyest − lavest
  tiere: number
  enere: number
  favoritt: string | null // brusen dommeren ga høyest (først servert ved likt)
  verst: string | null // brusen dommeren ga lavest
  avvik: number // snittavstand fra fellesskapets snitt per brus (lavt = treffer familien)
  traffVinneren: boolean // ga vinneren sin høyeste karakter
  vinnerKarakter: number | null // karakteren dommeren ga vinneren
}

export interface Par {
  a: string
  b: string
  avstand: number // snittavstand mellom karakterene deres på brus begge har smakt
  felles: number
}

export interface Forlop {
  nr: number
  navn: string
  snitt: number
  minutter: number | null // tid fra brusen ble servert til neste ble servert (eller testen ble avsluttet)
}

export interface Nokkeltall {
  brus: number
  dommere: number
  karakterer: number
  snitt: number
  median: number
  tiere: number
  enere: number
  minutter: number | null // fra testen startet til den ble avsluttet
  minutterPerBrus: number | null
}

export interface Sluttstatistikk {
  liste: BrusSlutt[]
  pall: BrusSlutt[] // de tre beste
  tall: Nokkeltall
  fordeling: number[] // indeks 0 = karakter 1
  dommere: DommerSlutt[] // sortert fra rausest til strengest
  likest: Par[] // smakstvillinger først
  ulikest: Par[]
  forlop: Forlop[] // i serveringsrekkefølge
  utmerkelser: Hoydepunkt[]
}

const minutterMellom = (fra?: string | null, til?: string | null): number | null => {
  if (!fra || !til) return null
  const ms = Date.parse(til) - Date.parse(fra)
  return Number.isFinite(ms) && ms >= 0 ? ms / 60000 : null
}

export function median(tall: number[]): number {
  if (!tall.length) return 0
  const s = [...tall].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function spredning(tall: number[]): number {
  if (tall.length < 2) return 0
  const m = snitt(tall)
  return Math.sqrt(snitt(tall.map((x) => (x - m) ** 2)))
}

/** «12 min» eller «1 t 5 min». */
export function formatMinutter(min: number): string {
  const m = Math.round(min)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} t${m % 60 ? ` ${m % 60} min` : ''}`
}

const avslorte = (t: Tilstand): Runde[] => t.runder.filter((r) => r.avslort && r.stemmer && r.stemmer.length > 0)

export function sluttstatistikk(t: Tilstand): Sluttstatistikk {
  const runder = avslorte(t)
  const alle = runder.flatMap((r) => r.stemmer!.map((s) => s.k))

  // Resultatlista med delt plass når snitt og antall stemmer er helt like.
  const sortert = runder
    .map((r) => {
      const k = r.stemmer!.map((s) => s.k).sort((a, b) => b - a)
      return {
        plass: 0,
        nr: r.nr,
        navn: brusNavn(r),
        snitt: snitt(k),
        median: median(k),
        antall: k.length,
        lavest: Math.min(...k),
        hoyest: Math.max(...k),
        spredning: spredning(k),
        tiere: k.filter((x) => x === 10).length,
        enere: k.filter((x) => x === 1).length,
        karakterer: k,
      }
    })
    .sort((a, b) => b.snitt - a.snitt || b.antall - a.antall || a.nr - b.nr)
  sortert.forEach((b, i) => {
    const forrige = sortert[i - 1]
    b.plass = forrige && Math.abs(forrige.snitt - b.snitt) < 1e-9 && forrige.antall === b.antall ? forrige.plass : i + 1
  })
  const vinner = sortert[0] ?? null
  const rundesnitt = new Map(sortert.map((b) => [b.nr, b.snitt]))

  // Dommerne
  const dommerListe: DommerSlutt[] = t.deltakere
    .map((d): DommerSlutt | null => {
      const mine = runder.flatMap((r) => r.stemmer!.filter((s) => s.d === d.id).map((s) => ({ r, k: s.k })))
      if (!mine.length) return null
      const k = mine.map((m) => m.k)
      const hoy = Math.max(...k)
      const lav = Math.min(...k)
      const fav = mine.find((m) => m.k === hoy)!
      const verst = mine.find((m) => m.k === lav)!
      const vinnerK = vinner ? (mine.find((m) => m.r.nr === vinner.nr)?.k ?? null) : null
      return {
        id: d.id,
        navn: d.navn,
        antall: k.length,
        snitt: snitt(k),
        median: median(k),
        hoyest: hoy,
        lavest: lav,
        spenn: hoy - lav,
        tiere: k.filter((x) => x === 10).length,
        enere: k.filter((x) => x === 1).length,
        favoritt: brusNavn(fav.r),
        verst: mine.length > 1 && lav < hoy ? brusNavn(verst.r) : null,
        avvik: snitt(mine.map((m) => Math.abs(m.k - (rundesnitt.get(m.r.nr) ?? m.k)))),
        traffVinneren: vinnerK !== null && vinnerK === hoy && sortert.length > 1,
        vinnerKarakter: vinnerK,
      }
    })
    .filter((d): d is DommerSlutt => d !== null)
    .sort((a, b) => b.snitt - a.snitt || a.navn.localeCompare(b.navn, 'nb'))

  // Smakstvillinger: snittavstand mellom to dommeres karakterer på brus begge har smakt (minst to felles).
  const par: Par[] = []
  for (let i = 0; i < dommerListe.length; i++) {
    for (let j = i + 1; j < dommerListe.length; j++) {
      const a = dommerListe[i]
      const b = dommerListe[j]
      const avstander: number[] = []
      for (const r of runder) {
        const ka = r.stemmer!.find((s) => s.d === a.id)?.k
        const kb = r.stemmer!.find((s) => s.d === b.id)?.k
        if (ka != null && kb != null) avstander.push(Math.abs(ka - kb))
      }
      if (avstander.length >= 2) par.push({ a: a.navn, b: b.navn, avstand: snitt(avstander), felles: avstander.length })
    }
  }
  const likest = [...par].sort((x, y) => x.avstand - y.avstand || y.felles - x.felles).slice(0, 3)
  const ulikest = [...par].sort((x, y) => y.avstand - x.avstand || y.felles - x.felles).slice(0, 3)

  // Kvelden brus for brus
  const iRekkefolge = [...runder].sort((a, b) => a.nr - b.nr)
  const forlop: Forlop[] = iRekkefolge.map((r, i) => ({
    nr: r.nr,
    navn: brusNavn(r),
    snitt: rundesnitt.get(r.nr) ?? 0,
    minutter: minutterMellom(r.tid, iRekkefolge[i + 1]?.tid ?? t.avsluttet),
  }))

  const fordeling = Array(10).fill(0) as number[]
  for (const k of alle) fordeling[k - 1]++

  const varighet = minutterMellom(t.start ?? iRekkefolge[0]?.tid, t.avsluttet)
  const tall: Nokkeltall = {
    brus: sortert.length,
    dommere: dommerListe.length,
    karakterer: alle.length,
    snitt: snitt(alle),
    median: median(alle),
    tiere: fordeling[9],
    enere: fordeling[0],
    minutter: varighet,
    minutterPerBrus: varighet !== null && sortert.length ? varighet / sortert.length : null,
  }

  return {
    liste: sortert,
    pall: sortert.slice(0, 3),
    tall,
    fordeling,
    dommere: dommerListe,
    likest,
    ulikest,
    forlop,
    utmerkelser: utmerkelser(sortert, dommerListe, likest, ulikest, forlop, tall),
  }
}

const navneliste = (navn: string[]) => (navn.length > 1 ? `${navn.slice(0, -1).join(', ')} og ${navn[navn.length - 1]}` : (navn[0] ?? ''))

function utmerkelser(liste: BrusSlutt[], dom: DommerSlutt[], likest: Par[], ulikest: Par[], forlop: Forlop[], tall: Nokkeltall): Hoydepunkt[] {
  const ut: Hoydepunkt[] = []
  if (!liste.length) return ut
  const vinner = liste[0]
  ut.push({ ikon: '👑', tittel: `Årets ${U().kort.toLowerCase()}`, tekst: `${vinner.navn} vant med ${formatSnitt(vinner.snitt)} i snitt` })

  if (liste.length >= 2) {
    const bunn = liste[liste.length - 1]
    ut.push({ ikon: '🥶', tittel: 'Kald skulder', tekst: `${bunn.navn} havnet sist med ${formatSnitt(bunn.snitt)}` })
    const omstridt = [...liste].sort((a, b) => b.spredning - a.spredning)[0]
    if (omstridt.spredning > 0) ut.push({ ikon: '⚡', tittel: 'Splittet familien', tekst: `${omstridt.navn} fikk alt fra ${omstridt.lavest} til ${omstridt.hoyest}` })
    const enigst = [...liste].filter((b) => b.antall >= 2).sort((a, b) => a.spredning - b.spredning)[0]
    if (enigst && enigst.nr !== omstridt.nr) {
      ut.push({
        ikon: '🤝',
        tittel: 'Mest enige',
        tekst: enigst.lavest === enigst.hoyest ? `Alle ga ${enigst.navn} karakteren ${enigst.lavest}` : `Om ${enigst.navn}: bare fra ${enigst.lavest} til ${enigst.hoyest}`,
      })
    }
  }
  const tierBrus = [...liste].sort((a, b) => b.tiere - a.tiere || b.snitt - a.snitt)[0]
  if (tierBrus.tiere > 0) ut.push({ ikon: '💯', tittel: 'Tierregn', tekst: `${tierBrus.navn} fikk ${tierBrus.tiere} ${tierBrus.tiere === 1 ? 'tier' : 'tiere'}` })
  const enerBrus = [...liste].sort((a, b) => b.enere - a.enere || a.snitt - b.snitt)[0]
  if (enerBrus.enere > 0) ut.push({ ikon: '🤢', tittel: 'Flest enere', tekst: `${enerBrus.navn} fikk ${enerBrus.enere} ${enerBrus.enere === 1 ? 'ener' : 'enere'}` })

  if (dom.length >= 2) {
    const raus = dom[0]
    const streng = dom[dom.length - 1]
    if (raus.snitt > streng.snitt) {
      ut.push({ ikon: '🎅', tittel: 'Rauseste dommer', tekst: `${raus.navn} ga ${formatSnitt(raus.snitt)} i snitt` })
      ut.push({ ikon: '🧐', tittel: 'Strengeste dommer', tekst: `${streng.navn} ga ${formatSnitt(streng.snitt)} i snitt` })
    }
    const erfarne = dom.filter((d) => d.antall >= 2)
    if (erfarne.length >= 2) {
      const smak = [...erfarne].sort((a, b) => a.avvik - b.avvik)[0]
      const rebell = [...erfarne].sort((a, b) => b.avvik - a.avvik)[0]
      ut.push({ ikon: '🎯', tittel: 'Familiens smaksdommer', tekst: `${smak.navn} var nærmest familiens snitt (±${formatSnitt(smak.avvik)})` })
      if (rebell.id !== smak.id) ut.push({ ikon: '🦄', tittel: 'Egen smak', tekst: `${rebell.navn} var lengst unna resten (±${formatSnitt(rebell.avvik)})` })
      const bredest = [...erfarne].sort((a, b) => b.spenn - a.spenn)[0]
      if (bredest.spenn > 0) ut.push({ ikon: '🎢', tittel: 'Hele skalaen', tekst: `${bredest.navn} brukte alt fra ${bredest.lavest} til ${bredest.hoyest}` })
    }
    const spaamenn = dom.filter((d) => d.traffVinneren)
    if (spaamenn.length && spaamenn.length < dom.length) {
      ut.push({ ikon: '🔮', tittel: 'Så vinneren', tekst: `${navneliste(spaamenn.map((d) => d.navn))} ga ${vinner.navn} sin høyeste karakter` })
    }
    const tierkonge = [...dom].sort((a, b) => b.tiere - a.tiere)[0]
    if (tierkonge.tiere >= 2) ut.push({ ikon: '🔟', tittel: 'Tierkongen', tekst: `${tierkonge.navn} delte ut ${tierkonge.tiere} tiere` })
  }
  if (likest[0]) ut.push({ ikon: '👯', tittel: 'Smakstvillinger', tekst: `${likest[0].a} og ${likest[0].b} skilte bare ${formatSnitt(likest[0].avstand)} i snitt` })
  if (ulikest[0] && likest[0] && ulikest[0].avstand > likest[0].avstand) {
    ut.push({ ikon: '🙈', tittel: 'Aldri enige', tekst: `${ulikest[0].a} og ${ulikest[0].b} skilte ${formatSnitt(ulikest[0].avstand)} i snitt` })
  }

  // Ble smaken bedre eller dårligere utover kvelden?
  if (forlop.length >= 4) {
    const halv = Math.floor(forlop.length / 2)
    const forst = snitt(forlop.slice(0, halv).map((f) => f.snitt))
    const sist = snitt(forlop.slice(forlop.length - halv).map((f) => f.snitt))
    if (Math.abs(sist - forst) >= 0.5) {
      ut.push(
        sist > forst
          ? { ikon: '📈', tittel: 'Best til slutt', tekst: `Siste halvdel fikk ${formatSnitt(sist)} mot ${formatSnitt(forst)} i starten` }
          : { ikon: '📉', tittel: 'Best i starten', tekst: `Første halvdel fikk ${formatSnitt(forst)} mot ${formatSnitt(sist)} til slutt` },
      )
    }
  }
  const tider = forlop.filter((f) => f.minutter !== null)
  if (tider.length >= 2) {
    const lengst = [...tider].sort((a, b) => b.minutter! - a.minutter!)[0]
    const kortest = [...tider].sort((a, b) => a.minutter! - b.minutter!)[0]
    if (lengst.minutter! - kortest.minutter! >= 1) {
      ut.push({ ikon: '🐢', tittel: 'Lengst i glasset', tekst: `${lengst.navn}: ${formatMinutter(lengst.minutter!)}` })
      ut.push({ ikon: '⚡', tittel: 'Raskeste runde', tekst: `${kortest.navn}: ${formatMinutter(kortest.minutter!)}` })
    }
  }
  if (tall.minutter !== null && tall.minutter >= 1) {
    ut.push({ ikon: '⏱️', tittel: 'Varighet', tekst: `${formatMinutter(tall.minutter)} med smaking` })
  }
  return ut
}

/** Kort tekst med resultatet, til deling i familiechatten. */
export function delingstekst(s: Sluttstatistikk): string {
  const medaljer = ['🥇', '🥈', '🥉']
  const linjer = [`${U().ikon} ${U().tittel}en er avgjort!`, '']
  s.liste.forEach((b, i) => linjer.push(`${medaljer[b.plass - 1] ?? `${i + 1}.`} ${b.navn}: ${formatSnitt(b.snitt)}`))
  linjer.push('', `${s.tall.dommere} dommere · ${s.tall.karakterer} karakterer · snitt ${formatSnitt(s.tall.snitt)}`)
  const smak = s.utmerkelser.find((u) => u.tittel === 'Familiens smaksdommer')
  if (smak) linjer.push(`🎯 ${smak.tekst}`)
  return linjer.join('\n')
}
