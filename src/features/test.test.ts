import { describe, expect, it } from 'vitest'
import {
  aktivRunde,
  endringerForDel2,
  erMed,
  dommere,
  fordeling,
  formatSnitt,
  hoydepunkter,
  karakterFarge,
  rensKode,
  rensNavn,
  sisteAvslorte,
  toppliste,
  venterPaa,
  type Tilstand,
  type Deltaker,
} from './test'

function tilstand(): Tilstand {
  return {
    kode: 'ABCD',
    versjon: 5,
    meg: 1,
    deltakere: [
      { id: 1, navn: 'Øyvind', aktiv: true },
      { id: 2, navn: 'Anne', aktiv: true },
      { id: 3, navn: 'Per', aktiv: true },
    ],
    runder: [
      { nr: 1, avslort: true, navn: 'Mack', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 8 }, { d: 2, k: 6 }, { d: 3, k: 7 }] },
      { nr: 2, avslort: true, navn: 'Dahls', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 2 }, { d: 2, k: 9 }, { d: 3, k: 3 }] },
      { nr: 3, avslort: true, navn: 'Hansa', stemt: [1, 2, 3], stemmer: [{ d: 1, k: 5 }, { d: 2, k: 5 }, { d: 3, k: 5 }] },
      { nr: 4, avslort: false, navn: null, stemt: [2], stemmer: null },
    ],
    mine: { '1': 8, '2': 2, '3': 5 },
  }
}

describe('julebrus', () => {
  it('renser kode og navn', () => {
    expect(rensKode(' ab-cdx ')).toBe('ABCD')
    expect(rensNavn('  Anne   Marie  ')).toBe('Anne Marie')
    expect(rensNavn('x'.repeat(30))).toHaveLength(20)
  })

  it('finner aktiv runde og hvem vi venter på', () => {
    const t = tilstand()
    expect(aktivRunde(t)?.nr).toBe(4)
    expect(sisteAvslorte(t)?.nr).toBe(3)
    expect(venterPaa(t).map((d) => d.navn)).toEqual(['Øyvind', 'Per'])
    t.deltakere[2].aktiv = false
    expect(venterPaa(t).map((d) => d.navn)).toEqual(['Øyvind'])
    t.runder[3].avslort = true
    expect(aktivRunde(t)).toBeNull()
    expect(venterPaa(t)).toEqual([])
  })

  it('lager toppliste etter snitt og hopper over skjulte runder', () => {
    const liste = toppliste(tilstand())
    expect(liste.map((b) => b.navn)).toEqual(['Mack', 'Hansa', 'Dahls'])
    expect(liste[0].snitt).toBe(7)
    expect(liste[2]).toMatchObject({ lavest: 2, hoyest: 9, antall: 3 })
    expect(liste[1].spredning).toBe(0)
  })

  it('regner ut dommerstatistikk', () => {
    const d = dommere(tilstand())
    const anne = d.find((x) => x.navn === 'Anne')!
    expect(anne.antall).toBe(3)
    expect(anne.snitt).toBeCloseTo(20 / 3)
    expect(anne.favoritt).toBe('Dahls')
    const per = d.find((x) => x.navn === 'Per')!
    expect(per.avvik).toBeLessThan(anne.avvik)
  })

  it('teller fordelingen av karakterer', () => {
    const f = fordeling(tilstand())
    expect(f).toHaveLength(10)
    expect(f[4]).toBe(3) // tre femmere
    expect(f.reduce((a, b) => a + b, 0)).toBe(9)
    expect(f[2]).toBe(1)
  })

  it('lager høydepunkter', () => {
    const h = hoydepunkter(tilstand())
    const titler = h.map((x) => x.tittel)
    expect(titler).toContain('Julebrusmester')
    expect(titler).toContain('Splittet familien')
    expect(titler).toContain('Helt enige')
    expect(titler).toContain('Familiens smaksdommer')
    expect(h[0].tekst).toBe('Mack leder med 7,0 i snitt')
  })

  it('gir ingen høydepunkter før noe er avslørt', () => {
    const t = tilstand()
    t.runder = [t.runder[3]]
    expect(hoydepunkter(t)).toEqual([])
    expect(toppliste(t)).toEqual([])
  })

  it('formaterer snitt og farger', () => {
    expect(formatSnitt(7.25)).toBe('7,3')
    expect(karakterFarge(1)).not.toBe(karakterFarge(10))
    expect(karakterFarge(15)).toBe(karakterFarge(10))
  })
})

describe('del 2: med eller ikke med', () => {
  const d = (id: number, med?: boolean, aktiv = true) => ({ id, navn: `D${id}`, aktiv, med }) as Deltaker
  it('erMed regner manglende felt som med', () => {
    expect(erMed(d(1))).toBe(true)
    expect(erMed(d(2, true))).toBe(true)
    expect(erMed(d(3, false))).toBe(false)
  })
  it('endringerForDel2 finner hvem som tas bort og tas med igjen', () => {
    const liste = [d(1, true), d(2, true), d(3, false), d(4, false)]
    expect(endringerForDel2(liste, new Set([1, 3]))).toEqual({ bort: [2], tilbake: [3] })
    expect(endringerForDel2(liste, new Set([1, 2]))).toEqual({ bort: [], tilbake: [] })
  })
})
