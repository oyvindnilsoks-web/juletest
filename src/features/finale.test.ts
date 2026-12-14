import { describe, expect, it } from 'vitest'
import type { Tilstand } from './test'
import { delingstekst, formatMinutter, median, sluttstatistikk } from './finale'

const tid = (min: number) => new Date(Date.UTC(2026, 11, 24, 18, min)).toISOString()

function ferdig(): Tilstand {
  return {
    kode: 'ABCD',
    versjon: 9,
    meg: 1,
    start: tid(0),
    avsluttet: tid(40),
    deltakere: [
      { id: 1, navn: 'Øyvind', aktiv: true },
      { id: 2, navn: 'Anne', aktiv: true },
      { id: 3, navn: 'Per', aktiv: true },
      { id: 4, navn: 'Tilskuer', aktiv: true },
    ],
    runder: [
      { nr: 1, tid: tid(2), avslort: true, navn: 'Mack', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 8 }, { d: 2, k: 7 }, { d: 3, k: 8 }] },
      { nr: 2, tid: tid(10), avslort: true, navn: 'Dahls', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 2 }, { d: 2, k: 10 }, { d: 3, k: 1 }] },
      { nr: 3, tid: tid(14), avslort: true, navn: 'Hansa', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 5 }, { d: 2, k: 5 }, { d: 3, k: 5 }] },
      { nr: 4, tid: tid(30), avslort: true, navn: 'Solo', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 10 }, { d: 2, k: 9 }, { d: 3, k: 10 }] },
    ],
    mine: {},
  }
}

describe('julebrusfinale', () => {
  it('regner median og formaterer minutter', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(median([])).toBe(0)
    expect(formatMinutter(12.4)).toBe('12 min')
    expect(formatMinutter(65)).toBe('1 t 5 min')
    expect(formatMinutter(120)).toBe('2 t')
  })

  it('lager resultatliste, pall og nøkkeltall', () => {
    const s = sluttstatistikk(ferdig())
    expect(s.liste.map((b) => b.navn)).toEqual(['Solo', 'Mack', 'Hansa', 'Dahls'])
    expect(s.pall.map((b) => b.plass)).toEqual([1, 2, 3])
    expect(s.liste[0]).toMatchObject({ median: 10, tiere: 2, lavest: 9, hoyest: 10 })
    expect(s.liste[3]).toMatchObject({ enere: 1, lavest: 1, hoyest: 10 })
    expect(s.tall).toMatchObject({ brus: 4, dommere: 3, karakterer: 12, tiere: 3, enere: 1, minutter: 40, minutterPerBrus: 10 })
    expect(s.fordeling).toHaveLength(10)
    expect(s.fordeling.reduce((a, b) => a + b, 0)).toBe(12)
  })

  it('gir delt plass ved helt likt resultat', () => {
    const t = ferdig()
    t.runder[2].stemmer = [{ d: 1, k: 8 }, { d: 2, k: 7 }, { d: 3, k: 8 }] // Hansa = Mack
    const s = sluttstatistikk(t)
    const mack = s.liste.find((b) => b.navn === 'Mack')!
    const hansa = s.liste.find((b) => b.navn === 'Hansa')!
    expect(mack.plass).toBe(2)
    expect(hansa.plass).toBe(2)
    expect(s.liste.find((b) => b.navn === 'Dahls')!.plass).toBe(4)
  })

  it('beskriver dommerne, også hvem som så vinneren', () => {
    const s = sluttstatistikk(ferdig())
    expect(s.dommere.map((d) => d.navn)).toEqual(['Anne', 'Øyvind', 'Per']) // rausest først
    expect(s.dommere.find((d) => d.navn === 'Tilskuer')).toBeUndefined()
    const per = s.dommere.find((d) => d.navn === 'Per')!
    expect(per).toMatchObject({ hoyest: 10, lavest: 1, spenn: 9, favoritt: 'Solo', verst: 'Dahls', traffVinneren: true, vinnerKarakter: 10 })
    const anne = s.dommere.find((d) => d.navn === 'Anne')!
    expect(anne.favoritt).toBe('Dahls')
    expect(anne.traffVinneren).toBe(false)
  })

  it('finner smakstvillinger og de som aldri er enige', () => {
    const s = sluttstatistikk(ferdig())
    expect([s.likest[0].a, s.likest[0].b].sort()).toEqual(['Per', 'Øyvind'])
    expect(s.ulikest[0].a === 'Anne' || s.ulikest[0].b === 'Anne').toBe(true)
  })

  it('følger kvelden brus for brus med tid per runde', () => {
    const s = sluttstatistikk(ferdig())
    expect(s.forlop.map((f) => f.minutter)).toEqual([8, 4, 16, 10])
  })

  it('deler ut morsomme utmerkelser', () => {
    const titler = sluttstatistikk(ferdig()).utmerkelser.map((u) => u.tittel)
    for (const t of ['Årets julebrus', 'Kald skulder', 'Splittet familien', 'Mest enige', 'Tierregn', 'Rauseste dommer', 'Strengeste dommer', 'Familiens smaksdommer', 'Smakstvillinger', 'Så vinneren', 'Lengst i glasset', 'Varighet']) {
      expect(titler).toContain(t)
    }
  })

  it('tåler en test uten avslørte brus og uten tider', () => {
    const t = ferdig()
    t.runder = []
    t.start = undefined
    const s = sluttstatistikk(t)
    expect(s.liste).toEqual([])
    expect(s.utmerkelser).toEqual([])
    expect(s.tall.minutter).toBeNull()
  })

  it('lager en delingstekst med medaljer', () => {
    const tekst = delingstekst(sluttstatistikk(ferdig()))
    expect(tekst).toContain('🥇 Solo: 9,7')
    expect(tekst).toContain('🥈 Mack')
  })
})
