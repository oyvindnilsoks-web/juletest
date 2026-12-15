import { describe, expect, it } from 'vitest'
import { KATALOG, katalogFor, logoUrl, sokKatalog } from './katalog'

describe('katalog', () => {
  it('har julebrus og juleøl, men ikke akevitt', () => {
    expect(katalogFor('brus').length).toBeGreaterThan(100)
    expect(katalogFor('ol').length).toBeGreaterThan(50)
    expect(katalogFor('akevitt')).toEqual([])
  })

  it('har ingen like navn innen samme type', () => {
    for (const varer of Object.values(KATALOG)) {
      const navn = varer.map((v) => v.navn.toLowerCase())
      expect(new Set(navn).size).toBe(navn.length)
    }
  })

  it('navnene passer i databasen (maks 40 tegn)', () => {
    for (const varer of Object.values(KATALOG)) for (const v of varer) expect(v.navn.length).toBeLessThanOrEqual(40)
  })

  it('logoUrl peker til riktig bildekilde', () => {
    expect(logoUrl('7044610871646')).toBe('/logo/7044610871646')
    expect(logoUrl('vmp-21078802')).toBe('/vmp/21078802-1.jpg')
  })
  it('bilde er et produktnummer', () => {
    for (const varer of Object.values(KATALOG)) for (const v of varer) if (v.bilde) expect(v.bilde).toMatch(/^(\d{8,14}|vmp-\d{5,9})$/)
  })

  it('søker i navn og fra, alle ord må treffe', () => {
    const brus = katalogFor('brus')
    expect(sokKatalog(brus, 'coop').every((v) => /coop/i.test(v.navn + v.fra))).toBe(true)
    expect(sokKatalog(brus, 'coop').length).toBeGreaterThanOrEqual(4)
    expect(sokKatalog(brus, 'rema sukkerfri').length).toBeGreaterThanOrEqual(2)
    expect(sokKatalog(brus, '  ')).toHaveLength(brus.length)
    expect(sokKatalog(brus, 'finnesikke')).toEqual([])
  })
})
