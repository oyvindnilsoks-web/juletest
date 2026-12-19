// Julebrustest: sluttresultatet som vises for alle når verten har avsluttet testen.
// All statistikk regnes ut i features/julebrusFinale.ts. Merk: Julebrus.tsx importerer denne fila, så
// verdier derfra brukes bare inne i komponentene (ikke på modulnivå) for å unngå sirkulær lasting.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { endringerForDel2, erMed, formatSnitt, karakterFarge, type Tilstand } from '../features/test'
import { delingstekst, formatMinutter, sluttstatistikk, type BrusSlutt, type DommerSlutt } from '../features/finale'
import { sti, U } from '../utgave'
import * as api from '../lib/api'
import { AlleKarakterer, BrusMini, chip, dempet, Feil, feilmelding, GULL, h2, knapp, Konfetti, KORT, ROD } from './Test'

const MEDALJE = ['🥇', '🥈', '🥉']
const PALLFARGE = ['linear-gradient(180deg, #ffe08a, #f5c451 55%, #c98a1c)', 'linear-gradient(180deg, #f1f4f8, #b9c2cf 60%, #7d8796)', 'linear-gradient(180deg, #f4b98a, #cd7f32 60%, #8a4f1b)']

const klokke = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }) : '')
const dato = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' }) : '')

export default function Finale({ t, plass, oppdater, tilskuer }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void; tilskuer?: ReactNode }) {
  const s = useMemo(() => sluttstatistikk(t), [t])
  const [feiring] = useState(() => {
    try {
      const n = `tavla.julebrus.finale.${t.kode}.${t.avsluttet}`
      if (sessionStorage.getItem(n)) return false
      sessionStorage.setItem(n, '1')
    } catch {
      /* ignorer */
    }
    return true
  })
  const erVert = !!plass.vert
  const meg = s.dommere.find((d) => d.id === plass.id) ?? null

  const rutenett: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16, alignItems: 'start' }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      {feiring && s.liste.length > 0 && <Konfetti />}

      <section className="jb-skjenk" style={{ ...KORT, textAlign: 'center', display: 'grid', gap: 10, border: `1px solid ${GULL}`, boxShadow: '0 0 60px rgba(245,196,81,.22)', position: 'relative', overflow: 'hidden', isolation: 'isolate' }}>
        <div className="jb-straaler" aria-hidden="true" />
        <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.2em', fontSize: '.85rem' }}>🏁 TESTEN ER AVSLUTTET</div>
        <h1 className="jb-glans" style={{ margin: 0, font: '900 clamp(2rem, 8vw, 3.4rem)/1.05 var(--font-display, inherit)' }}>
          {s.liste.length ? `${U().tittel}en er avgjort!` : 'Testen er avsluttet'}
        </h1>
        <p style={{ ...dempet, margin: 0 }}>
          {t.start ? `${dato(t.start)} · ${klokke(t.start)}–${klokke(t.avsluttet)}` : ''}
          {s.tall.minutter !== null && s.tall.minutter >= 1 ? ` · ${formatMinutter(s.tall.minutter)}` : ''}
        </p>
        {s.liste.length > 0 && <Pall t={t} liste={s.liste} />}
      </section>

      {s.liste.length === 0 ? (
        <section style={{ ...KORT, textAlign: 'center' }}>
          <p style={{ ...dempet, margin: 0 }}>Ingen fikk karakter før testen ble avsluttet.</p>
        </section>
      ) : (
        <>
          <Nokkeltall s={s} />
          {meg && <MinSmak d={meg} vinner={s.liste[0]} />}
          <section>
            <h2 style={{ ...h2, textAlign: 'center' }}>🏅 Utmerkelser</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
              {s.utmerkelser.map((u, i) => (
                <div key={u.tittel} className="jb-inn" style={{ ...KORT, padding: 14, animationDelay: `${i * 70}ms` }}>
                  <div style={{ fontSize: '1.9rem' }} aria-hidden="true">
                    {u.ikon}
                  </div>
                  <div style={{ fontWeight: 800, color: GULL }}>{u.tittel}</div>
                  <div style={{ color: 'rgba(255,255,255,.88)' }}>{u.tekst}</div>
                </div>
              ))}
            </div>
          </section>

          <div style={rutenett}>
            <Resultatliste t={t} liste={s.liste} />
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
              <Kvelden t={t} s={s} />
              <Fordeling fordeling={s.fordeling} />
            </div>
          </div>

          <section>
            <h2 style={{ ...h2, textAlign: 'center' }}>⚖️ Dommerne</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 10 }}>
              {s.dommere.map((d, i) => (
                <Dommerkort key={d.id} d={d} plass={i + 1} meg={d.id === plass.id} />
              ))}
            </div>
          </section>

          {(s.likest.length > 0 || s.ulikest.length > 0) && (
            <div style={rutenett}>
              {s.likest.length > 0 && (
                <Parliste tittel="👯 Smakstvillinger" tekst="Gir mest like karakterer" par={s.likest} />
              )}
              {s.ulikest.length > 0 && (
                <Parliste tittel="🙈 Aldri enige" tekst="Gir mest ulike karakterer" par={s.ulikest} />
              )}
            </div>
          )}

          <AlleKarakterer t={t} plass={plass} oppdater={oppdater} />
        </>
      )}

      <Handlinger t={t} plass={plass} oppdater={oppdater} tekst={s.liste.length ? delingstekst(s) : ''} erVert={erVert} />
      {tilskuer}
    </div>
  )
}

function Pall({ t, liste }: { t: Tilstand; liste: BrusSlutt[] }) {
  // Rekkefølge på pallen: 2 – 1 – 3
  const rekke = [liste[1], liste[0], liste[2]]
  const hoyde = [62, 92, 44]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'end', gap: 8, marginTop: 10, maxWidth: 560, width: '100%', justifySelf: 'center' }}>
      {rekke.map((b, i) => {
        if (!b) return <div key={i} />
        const plass = b.plass
        const farge = PALLFARGE[Math.min(plass, 3) - 1]
        return (
          <div key={b.nr} style={{ display: 'grid', gap: 6, justifyItems: 'center', minWidth: 0 }}>
            <div className="jb-pop" style={{ fontSize: i === 1 ? '2.6rem' : '2rem', animationDelay: `${[600, 1100, 200][i]}ms` }} aria-hidden="true">
              {i === 1 ? <span className="jb-krone">👑</span> : MEDALJE[plass - 1] ?? '🏅'}
            </div>
            <BrusMini t={t} nr={b.nr} storrelse={i === 1 ? 64 : 48} />
            <div className="jb-inn" style={{ fontWeight: 900, fontSize: i === 1 ? '1.25rem' : '1.02rem', lineHeight: 1.15, overflowWrap: 'anywhere', animationDelay: `${[700, 1200, 300][i]}ms` }}>
              {b.navn}
            </div>
            <div
              className="jb-stige"
              style={{
                width: '100%',
                height: hoyde[i] * 1.6,
                background: farge,
                borderRadius: '14px 14px 4px 4px',
                display: 'grid',
                alignContent: 'start',
                justifyItems: 'center',
                paddingTop: 8,
                color: '#2a1a00',
                boxShadow: 'inset 0 -10px 20px rgba(0,0,0,.18), 0 10px 24px rgba(0,0,0,.35)',
                animationDelay: `${[400, 900, 0][i]}ms`,
              }}
            >
              <span style={{ font: '900 1.9rem/1 var(--font-display, inherit)' }}>{formatSnitt(b.snitt)}</span>
              <span style={{ fontWeight: 800, fontSize: '.8rem', opacity: 0.75 }}>{plass}. plass</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Nokkeltall({ s }: { s: ReturnType<typeof sluttstatistikk> }) {
  const t = s.tall
  const ruter: { ikon: string; verdi: string; navn: string }[] = [
    { ikon: U().ikon, verdi: String(t.brus), navn: `${U().flere} smakt` },
    { ikon: '🧑‍⚖️', verdi: String(t.dommere), navn: 'dommere' },
    { ikon: '🗳️', verdi: String(t.karakterer), navn: 'karakterer gitt' },
    { ikon: '📊', verdi: formatSnitt(t.snitt), navn: 'snittkarakter' },
    { ikon: '〰️', verdi: formatSnitt(t.median), navn: 'median' },
    { ikon: '💯', verdi: String(t.tiere), navn: t.tiere === 1 ? 'tier' : 'tiere' },
    { ikon: '🤢', verdi: String(t.enere), navn: t.enere === 1 ? 'ener' : 'enere' },
    ...(t.minutter !== null && t.minutter >= 1 ? [{ ikon: '⏱️', verdi: formatMinutter(t.minutter), navn: 'smaketid' }] : []),
    ...(t.minutterPerBrus !== null && t.minutterPerBrus >= 1 ? [{ ikon: '🐌', verdi: formatMinutter(t.minutterPerBrus), navn: `per ${U().en}` }] : []),
  ]
  return (
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(46%, 140px), 1fr))', gap: 10 }}>
      {ruter.map((r, i) => (
        <div key={r.navn} className="jb-inn" style={{ ...KORT, padding: 12, textAlign: 'center', animationDelay: `${i * 50}ms` }}>
          <div style={{ fontSize: '1.4rem' }} aria-hidden="true">
            {r.ikon}
          </div>
          <div style={{ font: '900 1.6rem/1.1 var(--font-display, inherit)', color: GULL }}>{r.verdi}</div>
          <div style={{ color: 'rgba(255,255,255,.75)', fontSize: '.9rem' }}>{r.navn}</div>
        </div>
      ))}
    </section>
  )
}

function MinSmak({ d, vinner }: { d: DommerSlutt; vinner: BrusSlutt }) {
  return (
    <section style={{ ...KORT, border: `1px dashed ${GULL}` }}>
      <h2 style={h2}>🙂 Din smak, {d.navn}</h2>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
        <li>
          Du ga <b>{formatSnitt(d.snitt)}</b> i snitt (median {formatSnitt(d.median)}) på {d.antall} {U().flere}.
        </li>
        {d.favoritt && (
          <li>
            Din favoritt: <b>{d.favoritt}</b> ({d.hoyest}){d.verst ? <>, minst likt: <b>{d.verst}</b> ({d.lavest})</> : null}.
          </li>
        )}
        <li>
          {d.vinnerKarakter === null
            ? `Du smakte ikke vinneren ${vinner.navn}.`
            : d.traffVinneren
              ? `🔮 Du så vinneren: ${vinner.navn} fikk din høyeste karakter (${d.vinnerKarakter}).`
              : `Vinneren ${vinner.navn} fikk ${d.vinnerKarakter} av deg.`}
        </li>
        <li>Du var i snitt {formatSnitt(d.avvik)} unna familiens snitt per {U().en}.</li>
      </ul>
    </section>
  )
}

function Resultatliste({ t, liste }: { t: Tilstand; liste: BrusSlutt[] }) {
  return (
    <section style={KORT}>
      <h2 style={h2}>🏆 Hele resultatlista</h2>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 14 }}>
        {liste.map((b, i) => (
          <li key={b.nr} className="jb-inn" style={{ display: 'grid', gridTemplateColumns: '38px minmax(0, 1fr) auto', gap: 10, alignItems: 'center', animationDelay: `${i * 60}ms` }}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 99,
                display: 'grid',
                placeItems: 'center',
                fontWeight: 900,
                background: b.plass <= 3 ? PALLFARGE[b.plass - 1] : 'rgba(255,255,255,.12)',
                color: b.plass <= 3 ? '#2a1a00' : '#fff',
              }}
            >
              {b.plass}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, overflowWrap: 'anywhere', display: 'flex', alignItems: 'center', gap: 8 }}>
                <BrusMini t={t} nr={b.nr} storrelse={30} />
                <span>{b.navn}</span> <span style={{ fontWeight: 500, color: 'rgba(255,255,255,.6)', fontSize: '.85rem' }}>· {U().en} {b.nr}</span>
              </div>
              <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,.1)', margin: '4px 0', overflow: 'hidden' }}>
                <div className="jb-vekst" style={{ height: '100%', width: `${b.snitt * 10}%`, background: `linear-gradient(90deg, ${karakterFarge(b.snitt)}, ${karakterFarge(Math.min(10, b.snitt + 2))})`, borderRadius: 99 }} />
              </div>
              <div style={{ fontSize: '.82rem', color: 'rgba(255,255,255,.75)', display: 'flex', flexWrap: 'wrap', gap: '2px 10px' }}>
                <span>median {formatSnitt(b.median)}</span>
                <span>
                  {b.lavest}–{b.hoyest}
                </span>
                <span>± {formatSnitt(b.spredning)}</span>
                <span>{b.antall} stemmer</span>
                {b.tiere > 0 && <span>💯 {b.tiere}</span>}
                {b.enere > 0 && <span>🤢 {b.enere}</span>}
              </div>
              <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginTop: 4 }}>
                {b.karakterer.map((k, j) => (
                  <span key={j} style={{ minWidth: 20, padding: '1px 4px', borderRadius: 6, background: karakterFarge(k), fontSize: '.75rem', fontWeight: 800, textAlign: 'center' }}>
                    {k}
                  </span>
                ))}
              </div>
            </div>
            <span style={{ font: '900 1.6rem/1 var(--font-display, inherit)', color: karakterFarge(b.snitt) }}>{formatSnitt(b.snitt)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Kvelden({ t, s }: { t: Tilstand; s: ReturnType<typeof sluttstatistikk> }) {
  const harTid = s.forlop.some((f) => f.minutter !== null)
  const vinner = s.liste[0]?.nr
  return (
    <section style={KORT}>
      <h2 style={h2}>🕯️ Kvelden, {U().en} for {U().en}</h2>
      <p style={dempet}>I den rekkefølgen {U().alle} ble servert{harTid ? `, med tiden hver ${U().en} fikk` : ''}.</p>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
        {s.forlop.map((f) => (
          <li key={f.nr} style={{ display: 'grid', gridTemplateColumns: '30px 28px minmax(0, 1fr) 44px', gap: 8, alignItems: 'center' }}>
            <span style={{ color: 'rgba(255,255,255,.6)', fontWeight: 800 }}>#{f.nr}</span>
            <BrusMini t={t} nr={f.nr} storrelse={28} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.95rem' }}>
                <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {f.nr === vinner ? '👑 ' : ''}
                  {f.navn}
                </b>
                {f.minutter !== null && <span style={{ color: 'rgba(255,255,255,.65)', whiteSpace: 'nowrap', fontSize: '.85rem' }}>⏱ {formatMinutter(f.minutter)}</span>}
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,.1)', marginTop: 3, overflow: 'hidden' }}>
                <div className="jb-vekst" style={{ height: '100%', width: `${f.snitt * 10}%`, background: karakterFarge(f.snitt), borderRadius: 99 }} />
              </div>
            </div>
            <span style={{ fontWeight: 900, color: karakterFarge(f.snitt), textAlign: 'right' }}>{formatSnitt(f.snitt)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Fordeling({ fordeling }: { fordeling: number[] }) {
  const maks = Math.max(1, ...fordeling)
  return (
    <section style={KORT}>
      <h2 style={h2}>🎯 Alle karakterene</h2>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140 }}>
        {fordeling.map((n, i) => (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
            <span style={{ fontSize: '.8rem', color: 'rgba(255,255,255,.75)' }}>{n || ''}</span>
            <div className="jb-stige" style={{ animationDelay: `${i * 50}ms`, width: '100%', height: `${(n / maks) * 90}%`, minHeight: n ? 4 : 0, background: karakterFarge(i + 1), borderRadius: '8px 8px 3px 3px' }} />
            <span style={{ fontWeight: 800 }}>{i + 1}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function Dommerkort({ d, plass, meg }: { d: DommerSlutt; plass: number; meg: boolean }) {
  const rad = (a: string, b: ReactNode) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.9rem' }}>
      <span style={{ color: 'rgba(255,255,255,.7)' }}>{a}</span>
      <span style={{ fontWeight: 700, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>{b}</span>
    </div>
  )
  return (
    <div className="jb-inn" style={{ ...KORT, padding: 14, display: 'grid', gap: 4, border: meg ? `1px solid ${GULL}` : KORT.border }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
        <b style={{ fontSize: '1.1rem', overflowWrap: 'anywhere' }}>
          {plass === 1 ? '🎅 ' : ''}
          {d.navn}
          {meg ? ' (deg)' : ''}
        </b>
        <span style={{ font: '900 1.4rem/1 var(--font-display, inherit)', color: karakterFarge(d.snitt) }}>{formatSnitt(d.snitt)}</span>
      </div>
      {rad('Median', formatSnitt(d.median))}
      {rad('Fra–til', `${d.lavest}–${d.hoyest}`)}
      {rad('Favoritt', d.favoritt ?? '–')}
      {d.verst && rad('Minst likt', d.verst)}
      {rad('Tiere / enere', `${d.tiere} / ${d.enere}`)}
      {rad('Unna familiens snitt', `± ${formatSnitt(d.avvik)}`)}
      {d.traffVinneren && <div style={{ ...chip, justifySelf: 'start', marginTop: 4, fontSize: '.85rem', padding: '3px 10px' }}>🔮 Så vinneren</div>}
    </div>
  )
}

function Parliste({ tittel, tekst, par }: { tittel: string; tekst: string; par: { a: string; b: string; avstand: number; felles: number }[] }) {
  return (
    <section style={KORT}>
      <h2 style={h2}>{tittel}</h2>
      <p style={dempet}>{tekst} (snittforskjell per {U().en} begge har smakt).</p>
      <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 6 }}>
        {par.map((p) => (
          <li key={p.a + p.b}>
            <b>
              {p.a} & {p.b}
            </b>{' '}
            <span style={{ color: 'rgba(255,255,255,.7)' }}>
              ± {formatSnitt(p.avstand)} · {p.felles} {U().flere}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Handlinger({ t, plass, oppdater, tekst, erVert }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void; tekst: string; erVert: boolean }) {
  const [kopiert, setKopiert] = useState(false)
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  // Del 2: hvem som er med videre (huket av = med), og nye navn som legges til når testen åpnes
  const [valgt, setValgt] = useState<Set<number>>(() => new Set(t.deltakere.filter(erMed).map((d) => d.id)))
  const [nye, setNye] = useState<string[]>([])
  const [nyttNavn, setNyttNavn] = useState('')
  function veksle(id: number) {
    setValgt((v) => {
      const n = new Set(v)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }
  function leggTilNy() {
    const n = nyttNavn.trim()
    if (!n) return
    const finnes = t.deltakere.some((d) => d.navn.toLowerCase() === n.toLowerCase() && erMed(d)) || nye.some((x) => x.toLowerCase() === n.toLowerCase())
    if (finnes) return setFeil(`${n} er allerede med.`)
    setFeil('')
    setNye([...nye, n])
    setNyttNavn('')
  }
  async function del() {
    try {
      if (navigator.share) await navigator.share({ title: U().tittel, text: tekst })
      else {
        await navigator.clipboard.writeText(tekst)
        setKopiert(true)
      }
    } catch {
      /* avbrutt */
    }
  }
  async function aapne() {
    setJobber(true)
    setFeil('')
    try {
      // 1) Ta bort / ta med igjen (går mens testen er avsluttet), 2) åpne, 3) legg til nye navn
      const { bort, tilbake } = endringerForDel2(t.deltakere, valgt)
      for (const id of [...bort, ...tilbake]) {
        const r = await api.settMed(t.kode, plass.vert!, id, tilbake.includes(id))
        if (!r.ok) return setFeil(feilmelding(r.feil))
      }
      const s = await api.avslutt(t.kode, plass.vert!, false)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      const ikkeLagtTil: string[] = []
      for (const navn of nye) {
        const r = await api.vertLeggTil(t.kode, plass.vert!, navn).catch(() => null)
        if (!r?.ok) ikkeLagtTil.push(navn)
      }
      if (ikkeLagtTil.length) setFeil(`Testen er åpnet, men disse ble ikke lagt til: ${ikkeLagtTil.join(', ')}. Prøv igjen under «Inviter».`)
      oppdater()
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  return (
    <section style={{ ...KORT, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {tekst && (
          <button onClick={del} style={knapp(ROD, '#fff')}>
            {kopiert ? 'Resultatet er kopiert ✓' : '📤 Del resultatet'}
          </button>
        )}
        <a href={sti()} style={{ ...knapp('rgba(255,255,255,.12)', '#fff'), textDecoration: 'none' }}>
          Til start
        </a>
      </div>
      {erVert ? (
        <div>
          <h2 style={{ ...h2, fontSize: '1.1rem' }}>🔁 Del 2?</h2>
          <p style={dempet}>
            Åpne testen igjen for å servere flere {U().flere}. Alt som er smakt, er med videre, men snittet og statistikken regnes bare ut fra karakterene til dem som er med. Testen ligger lagret i 90 dager, så du kan også åpne den en annen dag med koden{' '}
            <b style={{ color: GULL, letterSpacing: '.15em' }}>{t.kode}</b>.
          </p>
          <h3 style={{ margin: '12px 0 6px', fontSize: '1rem' }}>Hvem er med i del 2?</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {t.deltakere.map((d) => {
              const med = valgt.has(d.id)
              return (
                <label key={d.id} style={{ ...chip, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: med ? 1 : 0.55 }}>
                  <input type="checkbox" checked={med} onChange={() => veksle(d.id)} />
                  {d.navn}
                </label>
              )
            })}
            {nye.map((n) => (
              <span key={n} style={{ ...chip, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                ✨ {n}
                <button onClick={() => setNye(nye.filter((x) => x !== n))} aria-label={`Fjern ${n}`} style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer', padding: 0 }}>
                  ✕
                </button>
              </span>
            ))}
          </div>
          <p style={{ ...dempet, fontSize: '.9rem' }}>Tar du bort noen, telles ikke karakterene deres med i snittet. De kan tas med igjen senere.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <input
              value={nyttNavn}
              onChange={(e) => setNyttNavn(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && leggTilNy()}
              placeholder="Ny deltaker (navn)"
              maxLength={30}
              style={{ flex: '1 1 160px', minWidth: 0, padding: '10px 12px', borderRadius: 12, border: '1px solid rgba(255,255,255,.25)', background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: '1rem' }}
            />
            <button onClick={leggTilNy} style={knapp('rgba(255,255,255,.12)', '#fff')}>
              Legg til
            </button>
          </div>
          <p style={{ ...dempet, fontSize: '.9rem', marginTop: 0 }}>Nye du legger til her, er med uten egen telefon (du stemmer for dem). Har de telefon, kan de heller skanne QR-koden når testen er åpnet.</p>
          <button onClick={aapne} disabled={jobber} style={knapp(GULL, '#3a2500')}>
            {jobber ? 'Åpner …' : `Åpne del 2 (${valgt.size + nye.length} med)`}
          </button>
        </div>
      ) : (
        <p style={{ ...dempet, margin: 0 }}>
          Koden er <b style={{ color: GULL, letterSpacing: '.15em' }}>{t.kode}</b>. Blir det en del 2, åpner verten testen igjen, og du er med som før.
        </p>
      )}
      {feil && <Feil>{feil}</Feil>}
    </section>
  )
}
