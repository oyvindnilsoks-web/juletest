import { describe, expect, it } from 'vitest'
import { rute } from './rute'

describe('rute', () => {
  it('forsiden', () => expect(rute('/')).toEqual({ type: null, kode: '', tv: false }))
  it('startsiden for en test', () => expect(rute('/brus')).toEqual({ type: 'brus', kode: '', tv: false }))
  it('tavle uten kode', () => expect(rute('/ol/tv')).toEqual({ type: 'ol', kode: '', tv: true }))
  it('kode i små bokstaver', () => expect(rute('/akevitt/abcd')).toEqual({ type: 'akevitt', kode: 'ABCD', tv: false }))
  it('tavle med kode og skråstrek til slutt', () => expect(rute('/brus/ABCD/tv/')).toEqual({ type: 'brus', kode: 'ABCD', tv: true }))
})
