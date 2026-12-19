// Juletesten (brus, øl, akevitt …): blindtest. Verten viser en QR-kode, alle blir med med fornavn,
// verten serverer én om gangen (navnet holdes skjult til slutt), alle gir karakter 1–10, og runden avsløres
// når alle har stemt. Statistikken oppdateres fortløpende for alle.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  aktivRunde,
  aktiveDeltakere,
  erMed,
  brusNavn,
  dommere,
  fordeling,
  formatSnitt,
  hoydepunkter,
  karakterFarge,
  karakterFra,
  KODE_MONSTER,
  rensKode,
  rensNavn,
  sisteAvslorte,
  toppliste,
  venterPaa,
  type Runde,
  type Tilstand,
} from '../features/test'
import * as api from '../lib/api'
import { fullSti, gaTil, sti, U } from '../utgave'
import Finale from './Finale'
import { MestPopulaere } from './Statistikk'
import { katalogFor, logoUrl, sokKatalog, type Katalogvare } from '../data/katalog'

export const GULL = '#f7c843'
export const ROD = '#e23b33'
export const GRONN = '#3cc46f'
/** Mørk kant under farger, gir «3D»-knapper og kort. */
const SKYGGE: Record<string, string> = { [GULL]: '#a8770d', [ROD]: '#8f1a14', [GRONN]: '#1f7a43' }
export const KORT: CSSProperties = {
  background: 'linear-gradient(180deg, #14493a, #0f3b2c)',
  border: '2px solid #22684f',
  borderRadius: 24,
  padding: 18,
  boxShadow: '0 6px 0 #062117, 0 16px 30px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08)',
}

const feiltekster = (): Record<string, string> => ({
  navn: 'Skriv inn et navn først.',
  passord: 'Feil kode eller passord.',
  passord_kort: 'Velg et passord på minst 4 tegn.',
  ingen_tester: 'Fant ingen tester med det navnet og passordet.',
  navn_tatt: 'Det navnet er tatt. Legg til en initial, f.eks. «Anne B».',
  ukjent: `Fant ingen ${U().tittel.toLowerCase()} med den koden. Den kan være utløpt (slettes etter 90 dager).`,
  fullt: 'Testen er full.',
  travelt: 'Det er travelt akkurat nå. Prøv igjen om litt.',
  pagaar: `Alle må stemme på ${U().den} som pågår før neste kan serveres.`,
  ikke_vert: 'Bare verten kan gjøre dette.',
  lukket: `Denne runden er allerede avslørt.`,
  ukjent_deltaker: 'Verten har satt deg på pause. Si fra, så slipper verten deg inn igjen.',
  avsluttet: 'Testen er avsluttet. Se resultatene!',
  brus_finnes: `Den står allerede på lista.`,
  bilde: 'Bildet ble for stort. Prøv igjen.',
  type: 'Ukjent test.',
})

export function feilmelding(f: unknown): string {
  const tekster = feiltekster()
  if (typeof f === 'string' && tekster[f]) return tekster[f]
  return 'Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.'
}

export function joinUrl(kode: string, tv = false) {
  return fullSti(kode, tv ? 'tv' : '')
}

/** Gjør juletesten installerbar som app (PWA) på telefonen mens siden er åpen. */
export function useJulebrusApp() {
  useEffect(() => {
    const lagt: HTMLElement[] = []
    const sett = (tag: 'link' | 'meta', attr: Record<string, string>) => {
      const el = document.createElement(tag)
      for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v)
      document.head.appendChild(el)
      lagt.push(el)
    }
    const tema = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const forTema = tema?.content
    if (tema) tema.content = '#0b2a1f'
    sett('link', { rel: 'manifest', href: `/${U().type}.webmanifest` })
    sett('link', { rel: 'apple-touch-icon', href: `/maskot/${U().type}-192.png` })
    sett('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' })
    sett('meta', { name: 'mobile-web-app-capable', content: 'yes' })
    sett('meta', { name: 'apple-mobile-web-app-title', content: U().kort })
    sett('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' })
    const tittel = document.title
    document.title = U().tittel
    return () => {
      lagt.forEach((el) => el.remove())
      if (tema && forTema) tema.content = forTema
      document.title = tittel
    }
  }, [])
}

type Installering = Event & { prompt: () => Promise<void> }
let ventendeInstall: Installering | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    ventendeInstall = e as Installering
  })
}

/** «Legg til på hjemskjermen»: ekte installering på Android/Chrome, forklaring på iPhone. */
function Installer() {
  const [vis, setVis] = useState<'' | 'ios'>('')
  const [kan, setKan] = useState(() => !!ventendeInstall)
  useEffect(() => {
    const f = () => setTimeout(() => setKan(!!ventendeInstall), 0)
    window.addEventListener('beforeinstallprompt', f)
    return () => window.removeEventListener('beforeinstallprompt', f)
  }, [])
  const installert = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (installert || (!kan && !ios)) return null
  return (
    <section style={{ ...KORT, display: 'grid', gap: 10 }}>
      <h2 style={{ ...h2, margin: 0 }}>📲 Legg {U().tittel} på hjemskjermen</h2>
      <p style={{ ...dempet, margin: 0 }}>Da åpnes den som en egen app i fullskjerm, uten adressefelt.</p>
      {kan ? (
        <button
          onClick={async () => {
            await ventendeInstall?.prompt().catch(() => {})
            ventendeInstall = null
            setKan(false)
          }}
          style={knapp(GULL, '#3a2500')}
        >
          Installer appen
        </button>
      ) : vis === 'ios' ? (
        <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 4 }}>
          <li>
            Trykk på <b>Del</b>-knappen <span aria-hidden="true">⬆️</span> i Safari.
          </li>
          <li>
            Velg <b>Legg til på Hjem-skjerm</b>.
          </li>
          <li>
            Trykk <b>Legg til</b>.
          </li>
        </ol>
      ) : (
        <button onClick={() => setVis('ios')} style={knapp('rgba(255,255,255,.12)', '#fff')}>
          Vis hvordan
        </button>
      )}
    </section>
  )
}

export default function Julebrus({ deler }: { deler: string[] }) {
  const kode = rensKode(deler[0] ?? '')
  useJulebrusApp()
  return (
    <div className="julebrus" style={{ minHeight: '100dvh', color: '#fff', position: 'relative', overflowX: 'clip', background: 'var(--himmel)' }}>
      <Stil />
      <Snofall />
      <div style={{ position: 'relative', zIndex: 1 }}>
        {KODE_MONSTER.test(kode) ? <Inngang key={kode} kode={kode} /> : <Start />}
      </div>
    </div>
  )
}

// ---------------- Startsiden ----------------

export function Logo({ liten, bredde }: { liten?: boolean; bredde?: string }) {
  const u = U()
  const del = u.tittel.match(/^(Jule)?(.*?)(test)$/i)
  return (
    <div
      className="jt-logo"
      role="img"
      aria-label={u.tittel}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: liten ? 'flex-start' : 'center',
        gap: liten ? '.6rem' : '1rem',
        width: bredde ?? (liten ? 'auto' : '100%'),
        margin: liten ? 0 : '0 auto',
        fontSize: liten ? '1rem' : 'clamp(1.2rem, 4.6vw, 1.9rem)',
      }}
    >
      <img src={`/maskot/${u.type}.webp`} alt="" className="jb-flyt" style={{ width: liten ? '3.2em' : '5.2em', height: 'auto', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.45))' }} />
      <div style={{ display: 'grid', lineHeight: 1, textAlign: 'left' }}>
        <span style={{ font: '600 .8em/1 var(--font-display)', letterSpacing: '.3em', color: GULL, textTransform: 'uppercase' }}>✦ {del?.[1] ? 'Jule' : 'Den store'} ✦</span>
        <span className="jt-ordmerke" style={{ fontSize: liten ? '2em' : '2.6em' }}>
          {del?.[1] ? del[2] : u.tittel.replace(/test$/i, '')}
          <span style={{ color: ROD }}>test</span>
        </span>
      </div>
    </div>
  )
}

function Start() {
  const [navn, setNavn] = useState('')
  const [passord, setPassord] = useState('')
  const [kode, setKode] = useState('')
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  const tidligere = api.mineTester()

  async function opprett() {
    const n = rensNavn(navn)
    if (!n) return setFeil(feilmelding('navn'))
    if (passord.length < 4) return setFeil(feilmelding('passord_kort'))
    setJobber(true)
    setFeil('')
    try {
      const s = await api.opprettTest(n, passord, U().type)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      api.lagrePlass(s.kode, { id: s.id, token: s.token, navn: n, vert: s.vert })
      gaTil(sti(s.kode))
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '20px 16px 60px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18 }}>
      <a href="/" style={{ ...chip, justifySelf: 'start', textDecoration: 'none' }}>
        ← Alle juletestene
      </a>
      <Logo />
      <p style={{ textAlign: 'center', margin: 0, fontSize: '1.1rem', color: 'rgba(255,255,255,.85)' }}>
        {U().ingress} Smak, gi karakter fra 1 til 10, og se hvilken {U().en} som vinner. {U().ikon}🎄
      </p>

      <section style={KORT}>
        <h2 style={h2}>🎅 Start en ny test</h2>
        <p style={dempet}>Du blir vert: du viser QR-koden, serverer {U().alle} og stemmer selv også. Velg ditt eget passord. Med navnet og passordet finner du testen igjen senere.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            opprett()
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Navnet ditt" maxLength={20} aria-label="Navnet ditt" style={felt} />
          <input value={passord} onChange={(e) => setPassord(e.target.value)} placeholder="Velg passord" type="password" aria-label="Velg et passord" autoComplete="new-password" minLength={4} style={{ ...felt, flex: '1 1 140px' }} />
          <button type="submit" disabled={jobber} style={knapp(GULL, '#3a2500')}>
            {jobber ? 'Starter …' : `Start ${U().tittel.toLowerCase()}`}
          </button>
        </form>
      </section>

      <section style={KORT}>
        <h2 style={h2}>🙋 Bli med</h2>
        <p style={dempet}>Skann QR-koden hos verten, eller skriv inn koden på fire bokstaver.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (KODE_MONSTER.test(kode)) gaTil(sti(kode))
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input
            value={kode}
            onChange={(e) => setKode(rensKode(e.target.value))}
            placeholder="KODE"
            aria-label="Kode"
            autoCapitalize="characters"
            style={{ ...felt, letterSpacing: '.3em', fontWeight: 800, textTransform: 'uppercase', flex: '0 1 180px' }}
          />
          <button type="submit" disabled={!KODE_MONSTER.test(kode)} style={knapp(ROD, '#fff')}>
            Bli med
          </button>
        </form>
      </section>

      <section style={KORT}>
        <h2 style={h2}>📺 Vis på TV eller storskjerm</h2>
        <p style={dempet}>Åpne denne siden i nettleseren på TV-en eller en PC, og velg tavlevisning. Den viser testen live, uten å bli med som deltaker.</p>
        <a href={sti('tv')} style={{ ...knapp('rgba(255,255,255,.12)', '#fff'), display: 'inline-block', textDecoration: 'none' }}>
          Åpne tavlevisning
        </a>
      </section>

      <TidligereTester />

      {tidligere.length > 0 && (
        <section style={KORT}>
          <h2 style={h2}>🕰️ Fortsett</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {tidligere.map((t) => (
              <a key={t.kode} href={sti(t.kode)} style={{ ...chip, textDecoration: 'none' }}>
                <b style={{ letterSpacing: '.15em' }}>{t.kode}</b> · {t.navn}
                {t.vert ? ' ⭐' : ''}
              </a>
            ))}
          </div>
        </section>
      )}
      {feil && <Feil>{feil}</Feil>}
      <MestPopulaere type={U().type} kort={KORT} />
      <Installer />
      <p style={{ ...dempet, textAlign: 'center', fontSize: '.85rem' }}>
        Fornavnene og karakterene lagres på en server i EU og slettes automatisk etter 90 dager uten bruk.
      </p>
    </main>
  )
}

/** Vertens tidligere tester (navn + eget passord): se resultatet eller åpne testen igjen som vert (del 2). */
function TidligereTester() {
  const [navn, setNavn] = useState('')
  const [passord, setPassord] = useState('')
  const [liste, setListe] = useState<api.TidligereTest[] | null>(null)
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  const [apner, setApner] = useState<string | null>(null)
  const [medKode, setMedKode] = useState(false)

  async function hent() {
    setJobber(true)
    setFeil('')
    try {
      const s = await api.tidligereTester(navn, passord, U().type)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      setListe(s.tester ?? [])
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }

  async function apneSomVert(t: api.TidligereTest) {
    const n = rensNavn(navn) || rensNavn(t.vert ?? '') || 'Vert'
    setApner(t.kode)
    setFeil('')
    try {
      const s = await api.taOver(t.kode, n, passord)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      api.lagrePlass(s.kode, { id: s.id, token: s.token, navn: s.navn, vert: s.vert })
      gaTil(sti(s.kode))
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setApner(null)
    }
  }

  const dato = (iso: string) => new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <section style={KORT}>
      <h2 style={h2}>🔁 Tidligere tester og resultater</h2>
      <p style={dempet}>Skriv navnet og passordet du valgte da du startet, så ser du testene dine. Du trenger ikke koden. Se resultatet, eller åpne testen igjen som vert og fortsett der dere slapp (del 2). Alt som er smakt og alle karakterer er med videre.</p>
      {liste === null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            hent()
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Navnet ditt" maxLength={20} aria-label="Navnet ditt" autoComplete="username" style={felt} />
          <input value={passord} onChange={(e) => setPassord(e.target.value)} placeholder="Passordet ditt" type="password" aria-label="Passordet ditt" autoComplete="current-password" style={{ ...felt, flex: '1 1 160px' }} />
          <button type="submit" disabled={jobber || !passord || !navn.trim()} style={knapp(GULL, '#3a2500')}>
            {jobber ? 'Henter …' : 'Vis testene mine'}
          </button>
        </form>
      ) : liste.length === 0 ? (
        <p style={dempet}>Du har ingen tester de siste 90 dagene.</p>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {liste.map((t) => (
            <div key={t.kode} style={{ border: '1px solid rgba(255,255,255,.18)', borderRadius: 14, padding: '12px 14px', background: 'rgba(0,0,0,.18)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px' }}>
                <b style={{ letterSpacing: '.2em', fontSize: '1.15rem' }}>{t.kode}</b>
                <span>{dato(t.opprettet)}</span>
                {t.vert && <span style={{ color: 'rgba(255,255,255,.72)' }}>⭐ {t.vert}</span>}
                <span style={{ color: 'rgba(255,255,255,.72)' }}>
                  {t.deltakere} med · {t.runder} {U().flere}
                </span>
                <span style={{ color: t.avsluttet ? GULL : GRONN, fontWeight: 700 }}>{t.avsluttet ? '🏁 Avsluttet' : '● Pågår'}</span>
              </div>
              {t.vinner && (
                <div>
                  🏆 <b>{t.vinner.navn}</b> <span style={{ color: 'rgba(255,255,255,.72)' }}>({String(t.vinner.snitt).replace('.', ',')})</span>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a href={sti(t.kode, 'tv')} style={{ ...knapp('rgba(255,255,255,.12)', '#fff'), textDecoration: 'none', display: 'inline-block' }}>
                  📊 Se resultatet
                </a>
                <button onClick={() => apneSomVert(t)} disabled={apner !== null} style={knapp(GULL, '#3a2500')}>
                  {apner === t.kode ? 'Åpner …' : '⭐ Åpne som vert'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {feil && <div style={{ marginTop: 10 }}><Feil>{feil}</Feil></div>}
      <div style={{ marginTop: 12 }}>
        {medKode ? (
          <TaOver />
        ) : (
          <button onClick={() => setMedKode(true)} style={{ background: 'none', border: 0, padding: 0, color: 'rgba(255,255,255,.72)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>
            Har du koden og vil bruke et annet navn?
          </button>
        )}
      </div>
    </section>
  )
}

/** Åpne en tidligere test som vert, også fra en ny telefon (koden + passordet verten valgte). */
function TaOver({ kode: fast }: { kode?: string }) {
  const [kode, setKode] = useState(fast ?? '')
  const [navn, setNavn] = useState('')
  const [passord, setPassord] = useState('')
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  const [apen, setApen] = useState(!fast)
  async function send() {
    const k = rensKode(kode)
    if (!KODE_MONSTER.test(k)) return setFeil('Skriv koden på fire bokstaver.')
    const n = rensNavn(navn)
    if (!n) return setFeil(feilmelding('navn'))
    setJobber(true)
    setFeil('')
    try {
      const s = await api.taOver(k, n, passord)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      api.lagrePlass(s.kode, { id: s.id, token: s.token, navn: s.navn, vert: s.vert })
      gaTil(sti(s.kode))
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  if (!apen) {
    return (
      <section style={{ ...KORT, textAlign: 'center' }}>
        <button onClick={() => setApen(true)} style={knapp('rgba(255,255,255,.12)', '#fff')}>
          ⭐ Er du verten? Åpne testen igjen (del 2)
        </button>
      </section>
    )
  }
  const skjema = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
    >
      {!fast && (
        <input
          value={kode}
          onChange={(e) => setKode(rensKode(e.target.value))}
          placeholder="KODE"
          aria-label="Kode til testen"
          autoCapitalize="characters"
          style={{ ...felt, letterSpacing: '.3em', fontWeight: 800, textTransform: 'uppercase', flex: '0 1 150px' }}
        />
      )}
      <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Navnet ditt i testen" maxLength={20} aria-label="Navnet ditt i testen" style={felt} />
      <input value={passord} onChange={(e) => setPassord(e.target.value)} placeholder="Vertens passord" type="password" aria-label="Passordet verten valgte" autoComplete="current-password" style={{ ...felt, flex: '1 1 140px' }} />
      <button type="submit" disabled={jobber} style={knapp(GULL, '#3a2500')}>
        {jobber ? 'Åpner …' : 'Åpne som vert'}
      </button>
      {feil && <div style={{ flexBasis: '100%' }}><Feil>{feil}</Feil></div>}
    </form>
  )
  if (!fast) return skjema
  return (
    <section style={KORT}>
      <h2 style={h2}>⭐ Åpne testen igjen som vert</h2>
      <p style={dempet}>Skriv navnet du hadde i testen og passordet verten valgte. Du kan også bruke en ny telefon.</p>
      {skjema}
    </section>
  )
}

// ---------------- Bli med (fra QR) ----------------

function Inngang({ kode }: { kode: string }) {
  const [plass, setPlass] = useState(() => api.minPlass(kode))
  if (plass) return <Spill kode={kode} plass={plass} glem={() => (api.glemPlass(kode), setPlass(null))} />
  return <BliMed kode={kode} ferdig={setPlass} />
}

function BliMed({ kode, ferdig }: { kode: string; ferdig: (p: api.MinPlass) => void }) {
  const [navn, setNavn] = useState('')
  const [feil, setFeil] = useState('')
  const [tatt, setTatt] = useState('')
  const [jobber, setJobber] = useState(false)
  const { t, oppdater } = useJulebrus(kode, null)
  async function send(fortsett = false) {
    const n = rensNavn(navn)
    if (!n) return setFeil(feilmelding('navn'))
    setJobber(true)
    setFeil('')
    setTatt('')
    try {
      const s = await api.bliMed(kode, n, fortsett)
      if (!s.ok) {
        if (s.feil === 'navn_tatt') return setTatt(n)
        return setFeil(feilmelding(s.feil))
      }
      const p = { id: s.id, token: s.token, navn: s.navn ?? n }
      api.lagrePlass(kode, p)
      ferdig(p)
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  // Avsluttet test: alle med koden kan se resultatet, og verten kan åpne den igjen (del 2).
  if (t?.avsluttet) {
    return (
      <main style={{ maxWidth: 1240, margin: '0 auto', padding: '12px 16px 60px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
        <a href={sti()} aria-label="Til start" className="jb-logo">
          <Logo liten />
        </a>
        <Finale t={t} plass={{ id: -1, token: '', navn: '' }} oppdater={oppdater} tilskuer={<TaOver kode={kode} />} />
      </main>
    )
  }

  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '24px 16px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18 }}>
      <Logo />
      <section style={{ ...KORT, textAlign: 'center' }}>
        <div style={{ fontSize: '3rem' }} aria-hidden="true">
          {U().ikon}
        </div>
        <h1 style={{ ...h2, fontSize: '1.6rem' }}>Velkommen til {U().tittel.toLowerCase()}en!</h1>
        <p style={dempet}>
          Kode <b style={{ letterSpacing: '.2em', color: GULL }}>{kode}</b>. Skriv fornavnet ditt, så er du med.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Fornavn" maxLength={20} aria-label="Fornavn" autoFocus style={{ ...felt, textAlign: 'center', fontSize: '1.3rem' }} />
          <button type="submit" disabled={jobber} style={{ ...knapp(GULL, '#3a2500'), fontSize: '1.2rem', padding: '16px' }}>
            {jobber ? 'Blir med …' : 'Bli med 🎄'}
          </button>
        </form>
        {tatt && (
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            <p style={{ margin: 0 }}>
              <b>{tatt}</b> er allerede med i testen. Er det deg (f.eks. på en ny telefon eller i del 2)?
            </p>
            <button onClick={() => send(true)} disabled={jobber} style={knapp(ROD, '#fff')}>
              Ja, fortsett som {tatt}
            </button>
            <p style={{ ...dempet, margin: 0, fontSize: '.9rem' }}>Hvis ikke: legg til en initial, f.eks. «{tatt} B».</p>
          </div>
        )}
      </section>
      {feil && <Feil>{feil}</Feil>}
      <a href={sti(kode, 'tv')} style={{ color: 'rgba(255,255,255,.85)', textAlign: 'center', fontWeight: 700 }}>
        📺 Er dette en TV eller storskjerm? Vis tavlevisning i stedet
      </a>
      <a href={sti()} style={{ color: 'rgba(255,255,255,.7)', textAlign: 'center' }}>
        Start eller bli med i en annen test
      </a>
    </main>
  )
}

// ---------------- Selve testen ----------------

type Fane = 'smak' | 'stats' | 'inviter'

function useBred() {
  const [bred, setBred] = useState(() => window.innerWidth >= 960)
  useEffect(() => {
    const opp = () => setBred(window.innerWidth >= 960)
    window.addEventListener('resize', opp)
    return () => window.removeEventListener('resize', opp)
  }, [])
  return bred
}

/** Henter testen og spør serveren hvert 2. sekund mens siden er synlig (billig: «uendret» når ingenting har skjedd). */
export function useJulebrus(kode: string, token: string | null) {
  const [t, setT] = useState<Tilstand | null>(null)
  const [nett, setNett] = useState<'ok' | 'feil'>('ok')
  const [ukjent, setUkjent] = useState(false)
  const versjon = useRef(0)

  const hent = useCallback(async () => {
    try {
      const s = await api.hentTest(kode, versjon.current, token)
      setNett('ok')
      if (!s.ok) {
        if (s.feil === 'ukjent') setUkjent(true)
        return
      }
      setUkjent(false)
      if (s.uendret) return
      // Koden hører til en annen utgave (f.eks. en øltest åpnet under /brus): gå til riktig adresse.
      const type = (s as Tilstand).type
      if (type && type !== U().type) {
        location.replace(location.pathname.replace(/^\/[^/]+/, `/${type}`))
        return
      }
      versjon.current = s.versjon
      setT(s as Tilstand)
    } catch {
      setNett('feil')
    }
  }, [kode, token])

  useEffect(() => {
    hent()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') hent()
    }, 2000)
    const synlig = () => document.visibilityState === 'visible' && hent()
    document.addEventListener('visibilitychange', synlig)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', synlig)
    }
  }, [hent])

  const oppdater = useCallback(() => {
    versjon.current = 0
    hent()
  }, [hent])

  return { t, nett, ukjent, oppdater }
}

function Spill({ kode, plass, glem }: { kode: string; plass: api.MinPlass; glem: () => void }) {
  const { t, nett, ukjent, oppdater: etterHandling } = useJulebrus(kode, plass.token)
  const [skjult, setSkjult] = useState<Record<string, string>>({})
  const [utenTlf, setUtenTlf] = useState<Record<string, number>>({})
  const [fane, setFane] = useState<Fane>(plass.vert ? 'inviter' : 'smak')
  const bred = useBred()
  const erVert = !!plass.vert

  // Verten får vite hva som er servert (skjult for de andre).
  const aktiv = t ? aktivRunde(t) : null
  const tVersjon = t?.versjon
  const aktivNr = aktiv?.nr
  useEffect(() => {
    if (!erVert || !aktivNr) return
    api
      .hentSkjult(kode, plass.vert!)
      .then((s) => {
        if (!s.ok) return
        if (s.skjult) setSkjult((f) => ({ ...f, ...s.skjult }))
        setUtenTlf(s.uten_telefon ?? {})
      })
      .catch(() => {})
  }, [erVert, aktivNr, tVersjon, kode, plass.vert])

  if (ukjent) {
    return (
      <main style={{ maxWidth: 560, margin: '0 auto', padding: '24px 16px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
        <Logo />
        <Feil>{feiltekster().ukjent}</Feil>
        <button onClick={glem} style={knapp(GULL, '#3a2500')}>
          Til start
        </button>
      </main>
    )
  }
  if (!t) return <p style={{ padding: 40, textAlign: 'center' }}>Henter {U().tittel.toLowerCase()}en … {U().ikon}</p>

  const header = (
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 16px', maxWidth: 1240, margin: '0 auto' }}>
      <a href={sti()} aria-label="Til start" className="jb-logo">
        <Logo liten />
      </a>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end', fontSize: '.9rem', minWidth: 0 }}>
        {nett === 'feil' && <span style={{ ...chip, background: 'rgba(224,48,63,.3)' }}>📡 Mister nett …</span>}
        <span style={{ ...chip, padding: '5px 10px', maxWidth: '34vw', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', display: 'inline-block' }}>
          {erVert ? '⭐ ' : '🙂 '}
          {plass.navn}
        </span>
        <span style={{ ...chip, padding: '5px 10px', letterSpacing: '.14em', fontWeight: 800, color: GULL }}>{t.kode}</span>
      </div>
    </header>
  )

  // Verten har avsluttet: alle får sluttresultatet i stedet for smakingen.
  if (t.avsluttet) {
    return (
      <>
        {header}
        <main style={{ maxWidth: 1240, margin: '0 auto', padding: '6px 16px 60px' }}>
          <Finale t={t} plass={plass} oppdater={etterHandling} />
        </main>
      </>
    )
  }

  const smak = <Smak t={t} plass={plass} skjult={skjult} utenTlf={utenTlf} oppdater={etterHandling} />
  const stats = <Statistikk t={t} plass={plass} oppdater={etterHandling} />
  const inviter = <Inviter t={t} plass={plass} oppdater={etterHandling} />
  const venstre = fane === 'inviter' ? inviter : smak

  return (
    <>
      {header}
      <main style={{ maxWidth: 1240, margin: '0 auto', padding: '6px 16px 120px' }}>
        {bred ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
            <div key={fane} className="jb-fane">
              {venstre}
            </div>
            <div>{stats}</div>
          </div>
        ) : (
          <div key={fane} className="jb-fane">
            {fane === 'smak' ? smak : fane === 'stats' ? stats : inviter}
          </div>
        )}
      </main>
      <Meny fane={bred && fane === 'stats' ? 'smak' : fane} sett={setFane} bred={bred} venter={venterPaa(t).length} />
    </>
  )
}

function Meny({ fane, sett, bred, venter }: { fane: Fane; sett: (f: Fane) => void; bred: boolean; venter: number }) {
  const valg: { id: Fane; ikon: string; navn: string }[] = [
    { id: 'smak', ikon: U().ikon, navn: bred ? 'Smak & stats' : 'Smak' },
    ...(bred ? [] : [{ id: 'stats' as Fane, ikon: '📊', navn: 'Statistikk' }]),
    { id: 'inviter', ikon: '📱', navn: 'Inviter' },
  ]
  return (
    <nav
      aria-label="Meny"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 'max(12px, env(safe-area-inset-bottom))',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 6,
        padding: 6,
        borderRadius: 999,
        background: 'rgba(8,18,38,.82)',
        border: '1px solid rgba(255,255,255,.16)',
        boxShadow: '0 12px 40px rgba(0,0,0,.5)',
        backdropFilter: 'blur(12px)',
        zIndex: 20,
        width: 'min(460px, calc(100vw - 24px))',
      }}
    >
      {valg.map((v) => {
        const valgt = fane === v.id
        return (
          <button
            key={v.id}
            onClick={() => sett(v.id)}
            aria-current={valgt ? 'page' : undefined}
            style={{
              flex: 1,
              border: 0,
              borderRadius: 999,
              padding: '10px 6px',
              cursor: 'pointer',
              background: valgt ? `linear-gradient(135deg, ${ROD}, #b3122b)` : 'transparent',
              color: '#fff',
              font: '700 .95rem/1.1 var(--font-display, inherit)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
              position: 'relative',
            }}
          >
            <span style={{ fontSize: '1.35rem' }} aria-hidden="true">
              {v.ikon}
            </span>
            {v.navn}
            {v.id === 'smak' && venter > 0 && (
              <span style={{ position: 'absolute', top: 2, right: '22%', background: GULL, color: '#3a2500', borderRadius: 999, fontSize: '.72rem', padding: '1px 6px' }}>{venter}</span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

// ---------------- Smak-fanen ----------------

function Smak({ t, plass, skjult, utenTlf, oppdater }: { t: Tilstand; plass: api.MinPlass; skjult: Record<string, string>; utenTlf: Record<string, number>; oppdater: () => void }) {
  const aktiv = aktivRunde(t)
  const siste = sisteAvslorte(t)
  const erVert = !!plass.vert
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      {aktiv ? (
        <AktivRunde key={aktiv.nr} t={t} r={aktiv} plass={plass} skjult={skjult[aktiv.nr]} oppdater={oppdater} />
      ) : siste ? (
        <Avsloring key={siste.nr} t={t} r={siste} />
      ) : (
        <section className="jb-skjenk" style={{ ...KORT, textAlign: 'center' }}>
          <div className="jb-vugge" style={{ fontSize: '4rem', display: 'inline-block' }} aria-hidden="true">
            🍾
          </div>
          <h2 style={h2}>{erVert ? `Klar for første ${U().en}?` : `Venter på første ${U().en} …`}</h2>
          <p style={dempet}>
            {erVert
              ? `Vis QR-koden under «Inviter» til alle er med, og server den første her under.`
              : `Verten skjenker snart. Hva det er, holdes hemmelig helt til testen er slutt.`}
          </p>
          <Deltakerliste t={t} />
        </section>
      )}
      {erVert && aktiv && <StemForAndre t={t} r={aktiv} plass={plass} utenTlf={utenTlf} oppdater={oppdater} />}
      {erVert && !aktiv && <Server t={t} plass={plass} oppdater={oppdater} />}
      {erVert && t.runder.length > 0 && <Avslutt t={t} plass={plass} oppdater={oppdater} />}
    </div>
  )
}

/** Animert glass som fylles med noe mystisk og bobler. */
export function Glass({ storrelse = 120, farge = U().farge, rist = false }: { storrelse?: number; farge?: string; rist?: boolean }) {
  return (
    <div className={rist ? 'jb-rist' : 'jb-vugge'} aria-hidden="true" style={{ width: storrelse * 0.72, height: storrelse, margin: '0 auto', position: 'relative' }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: `${storrelse * 0.08}px ${storrelse * 0.08}px ${storrelse * 0.2}px ${storrelse * 0.2}px`,
          border: '3px solid rgba(255,255,255,.75)',
          borderTop: '3px solid rgba(255,255,255,.35)',
          overflow: 'hidden',
          background: 'rgba(255,255,255,.08)',
          boxShadow: `inset -8px 0 14px rgba(255,255,255,.15), 0 10px 30px ${farge}66`,
        }}
      >
        <div className="jb-fyll" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '78%', background: `linear-gradient(180deg, ${farge}cc, ${farge})` }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, background: 'rgba(255,255,255,.55)', filter: 'blur(1px)' }} />
          {Array.from({ length: 9 }, (_, i) => (
            <span
              key={i}
              className="jb-boble"
              style={{ left: `${10 + ((i * 29) % 80)}%`, width: 4 + (i % 3) * 2, height: 4 + (i % 3) * 2, animationDelay: `${(i * 0.37) % 2.4}s`, animationDuration: `${1.6 + (i % 4) * 0.4}s` }}
            />
          ))}
        </div>
        <div style={{ position: 'absolute', top: '8%', left: '14%', width: '12%', height: '70%', borderRadius: 99, background: 'rgba(255,255,255,.28)' }} />
      </div>
      {U().type === 'brus' && <div style={{ position: 'absolute', top: -storrelse * 0.18, right: storrelse * 0.12, width: 6, height: storrelse * 0.6, background: `repeating-linear-gradient(180deg, #fff 0 8px, ${ROD} 8px 16px)`, borderRadius: 4, transform: 'rotate(14deg)', zIndex: -1 }} />}
    </div>
  )
}

function AktivRunde({ t, r, plass, skjult, oppdater }: { t: Tilstand; r: Runde; plass: api.MinPlass; skjult?: string; oppdater: () => void }) {
  const lagret = t.mine[String(r.nr)] ?? null
  const [valgt, setValgt] = useState<number | null>(lagret)
  const [trykk, setTrykk] = useState(0) // øker ved hvert trykk så animasjonen spilles på nytt
  const [feil, setFeil] = useState('')
  const [visHemmelig, setVisHemmelig] = useState(false)
  useEffect(() => setValgt(lagret), [lagret])
  const meg = t.deltakere.find((d) => d.id === plass.id)
  const paPause = meg && !meg.aktiv
  const tattBort = meg && !erMed(meg)
  const aktive = aktiveDeltakere(t)
  const antallStemt = aktive.filter((d) => r.stemt.includes(d.id)).length

  async function gi(k: number) {
    setValgt(k)
    setTrykk((x) => x + 1)
    setFeil('')
    try {
      const s = await api.stem(t.kode, plass.token, r.nr, k)
      if (!s.ok) setFeil(feilmelding(s.feil))
      oppdater()
    } catch {
      setFeil(feilmelding(null))
    }
  }

  async function tvingAvsloring() {
    if (!confirm('Avslutte runden nå, selv om ikke alle har stemt?')) return
    const s = await api.avslor(t.kode, plass.vert!).catch(() => null)
    if (!s?.ok) setFeil(feilmelding(s?.feil))
    oppdater()
  }

  return (
    <section className="jb-skjenk" style={{ ...KORT, textAlign: 'center', display: 'grid', gap: 14 }}>
      <div>
        <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.2em', fontSize: '.85rem' }}>RUNDE {r.nr}</div>
        <h2 style={{ ...h2, fontSize: 'clamp(2rem, 7vw, 3rem)', margin: '4px 0 14px' }}>{U().stor} {r.nr}</h2>
        <Glass storrelse={110} />
        <p style={{ ...dempet, margin: '12px 0 0' }}>Hemmelig {U().en}! Smak, og gi karakter fra 1 til 10.</p>
      </div>

      {plass.vert && (
        <button
          onClick={() => setVisHemmelig((v) => !v)}
          style={{ ...chip, justifySelf: 'center', cursor: 'pointer', border: `1px dashed ${GULL}` }}
          aria-label="Vis eller skjul hva som er servert"
        >
          🤫 Servert:{' '}
          <b style={{ filter: visHemmelig ? 'none' : 'blur(7px)', transition: 'filter .2s', marginLeft: 4 }}>{skjult ?? '…'}</b>
        </button>
      )}

      {paPause ? (
        <Feil>{tattBort ? 'Du er ikke med i denne delen av testen. Si fra til verten hvis du vil være med.' : feiltekster().ukjent_deltaker}</Feil>
      ) : (
        <Karakterknapper valgt={valgt} trykk={trykk} gi={gi} />
      )}
      {valgt != null && !paPause && (
        <p key={`${valgt}-${trykk}`} className="jb-pop" style={{ margin: 0, fontWeight: 700 }}>
          Du ga <span style={{ color: karakterFarge(valgt) }}>{valgt}</span> {valgt >= 9 ? '🤩' : valgt >= 7 ? '😋' : valgt >= 5 ? '🙂' : valgt >= 3 ? '😕' : '🤢'} Du kan endre helt til alle har stemt.
        </p>
      )}

      <div>
        <div style={{ height: 12, borderRadius: 99, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}>
          <div className="jb-skimmer" style={{ height: '100%', width: `${aktive.length ? (antallStemt / aktive.length) * 100 : 0}%`, transition: 'width .6s cubic-bezier(.2,1.2,.4,1)' }} />
        </div>
        <p style={{ ...dempet, margin: '8px 0' }}>
          {antallStemt} av {aktive.length} har stemt
        </p>
        <Deltakerliste t={t} runde={r} />
      </div>
      {plass.vert && (
        <button onClick={tvingAvsloring} style={{ ...knapp('transparent', '#fff'), border: '1px solid rgba(255,255,255,.3)', justifySelf: 'center' }}>
          Avslør nå (uten å vente)
        </button>
      )}
      {feil && <Feil>{feil}</Feil>}
    </section>
  )
}

function Karakterknapper({ valgt, trykk, gi, liten }: { valgt: number | null; trykk?: number; gi: (k: number) => void; liten?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: liten ? 'repeat(10, 1fr)' : 'repeat(5, 1fr)', gap: liten ? 4 : 8 }} role="group" aria-label="Gi karakter">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((k) => {
        const er = valgt === k
        return (
          <button
            key={er ? `${k}-${trykk ?? 0}` : k}
            onClick={() => gi(k)}
            aria-pressed={er}
            className={er ? 'jb-karakter jb-valgt' : 'jb-karakter'}
            style={{
              aspectRatio: liten ? undefined : '1',
              padding: liten ? '8px 0' : 0,
              border: er ? `${liten ? 2 : 3}px solid #fff` : '1px solid rgba(255,255,255,.2)',
              borderRadius: liten ? 10 : 18,
              background: er ? karakterFarge(k) : `${karakterFarge(k)}47`,
              color: '#fff',
              font: liten ? '800 .95rem/1 var(--font-display, inherit)' : '800 clamp(1.4rem, 5vw, 2rem)/1 var(--font-display, inherit)',
              cursor: 'pointer',
              boxShadow: er ? `0 0 24px ${karakterFarge(k)}` : 'none',
              position: 'relative',
            }}
          >
            {k}
            {er && !liten && <span className="jb-ring" style={{ borderColor: karakterFarge(k) }} aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

/** Verten stemmer for de uten telefon (og kan overstyre for andre) i runden som pågår. */
function StemForAndre({ t, r, plass, utenTlf, oppdater }: { t: Tilstand; r: Runde; plass: api.MinPlass; utenTlf: Record<string, number>; oppdater: () => void }) {
  const [feil, setFeil] = useState('')
  const [lokalt, setLokalt] = useState<Record<number, number | null>>({})
  const andre = t.deltakere.filter((d) => d.id !== plass.id && d.aktiv)
  const utenTelefon = andre.filter((d) => d.telefon === false)
  const medTelefon = andre.filter((d) => d.telefon !== false)
  if (andre.length === 0) return null

  async function sett(id: number, k: number | null) {
    setLokalt((l) => ({ ...l, [id]: k }))
    setFeil('')
    const s = await api.vertStem(t.kode, plass.vert!, id, r.nr, k).catch(() => null)
    if (!s?.ok) setFeil(feilmelding(s?.feil))
    oppdater()
  }

  const rad = (id: number, navn: string, vis: boolean) => {
    const stemt = r.stemt.includes(id)
    const verdi = id in lokalt ? lokalt[id] : vis ? (utenTlf[String(id)] ?? null) : null
    return (
      <li key={id} style={{ display: 'grid', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <b>
            {vis ? '📵 ' : '📱 '}
            {navn}
          </b>
          <span style={{ fontSize: '.85rem', color: stemt ? GRONN : 'rgba(255,255,255,.6)' }}>
            {stemt ? '✅ har stemt' : '⏳ venter'}
            {stemt && (
              <button onClick={() => sett(id, null)} style={{ marginLeft: 8, background: 'none', border: 0, color: 'rgba(255,255,255,.6)', cursor: 'pointer', textDecoration: 'underline' }}>
                fjern
              </button>
            )}
          </span>
        </div>
        <Karakterknapper liten valgt={verdi} gi={(k) => sett(id, k)} />
      </li>
    )
  }

  return (
    <section className="jb-skjenk" style={{ ...KORT, border: `1px dashed ${GULL}` }}>
      <h2 style={h2}>📝 Stem for andre</h2>
      {utenTelefon.length > 0 ? (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 14 }}>{utenTelefon.map((d) => rad(d.id, d.navn, true))}</ul>
      ) : (
        <p style={dempet}>Har noen ikke telefon? Legg dem til under «Inviter», så kan du gi karakter for dem her.</p>
      )}
      {medTelefon.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', color: 'rgba(255,255,255,.8)' }}>Rett for noen med telefon (karakteren deres er skjult)</summary>
          <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'grid', gap: 14 }}>{medTelefon.map((d) => rad(d.id, d.navn, false))}</ul>
        </details>
      )}
      {feil && <Feil>{feil}</Feil>}
    </section>
  )
}

export function Deltakerliste({ t, runde }: { t: Tilstand; runde?: Runde }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
      {t.deltakere.filter(erMed).map((d, i) => {
        const stemt = runde?.stemt.includes(d.id)
        return (
          <span
            key={`${d.id}-${stemt ? 'ja' : 'nei'}`}
            className={stemt ? 'jb-pop' : 'jb-inn'}
            style={{
              ...chip,
              animationDelay: stemt ? '0ms' : `${i * 40}ms`,
              opacity: d.aktiv ? 1 : 0.45,
              background: stemt ? 'rgba(47,179,107,.28)' : 'rgba(255,255,255,.08)',
              borderColor: stemt ? GRONN : 'rgba(255,255,255,.15)',
            }}
          >
            {runde ? (stemt ? '✅ ' : d.aktiv ? '⏳ ' : '💤 ') : d.telefon === false ? '📵 ' : '🎄 '}
            {d.navn}
          </span>
        )
      })}
    </div>
  )
}

/** Logobildet til en avslørt runde (null mens det hentes eller når det ikke finnes). */
export function useBrusBilde(kode: string, r: Runde | undefined | null) {
  const versjon = r?.avslort ? (r.bilde ?? null) : null
  const nr = r?.nr
  const [bilde, setBilde] = useState<{ nokkel: string; url: string | null } | null>(null)
  const nokkel = `${kode}/${nr}/${versjon}`
  useEffect(() => {
    if (!versjon || !nr) return
    let aktiv = true
    api.hentBilde(kode, nr, versjon).then((url) => aktiv && setBilde({ nokkel, url }))
    return () => {
      aktiv = false
    }
  }, [kode, nr, versjon, nokkel])
  return versjon && bilde?.nokkel === nokkel ? bilde.url : null
}

/** Liten miniatyr av logoen (eller et glass når det ikke er tatt bilde). */
export function BrusMini({ t, nr, storrelse = 34 }: { t: Tilstand; nr: number; storrelse?: number | string }) {
  const r = t.runder.find((x) => x.nr === nr)
  const bilde = useBrusBilde(t.kode, r)
  const stil: CSSProperties = { width: storrelse, height: storrelse, borderRadius: '28%', flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden', background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.18)' }
  if (!bilde) return <span style={{ ...stil, fontSize: typeof storrelse === 'number' ? storrelse * 0.55 : '1.2em' }} aria-hidden="true">{U().ikon}</span>
  return <img src={bilde} alt="" style={{ ...stil, objectFit: 'cover', background: '#fff' }} />
}

/** Teller opp til et tall (for snittet ved avsløring). */
function Opptelling({ til, varighet = 1200 }: { til: number; varighet?: number }) {
  const [verdi, setVerdi] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setVerdi(til)
    let ramme = 0
    const start = performance.now()
    const steg = (naa: number) => {
      const x = Math.min(1, (naa - start) / varighet)
      setVerdi(til * (1 - Math.pow(1 - x, 3)))
      if (x < 1) ramme = requestAnimationFrame(steg)
    }
    ramme = requestAnimationFrame(steg)
    return () => cancelAnimationFrame(ramme)
  }, [til, varighet])
  return <>{formatSnitt(verdi)}</>
}

export function Avsloring({ t, r, stor }: { t: Tilstand; r: Runde; stor?: boolean }) {
  const bilde = useBrusBilde(t.kode, r)
  const stemmer = r.stemmer ?? []
  const s = stemmer.length ? stemmer.reduce((a, b) => a + b.k, 0) / stemmer.length : 0
  const plass = toppliste(t).findIndex((b) => b.nr === r.nr) + 1
  // Første gang brusen avsløres på denne enheten: trommevirvel, nedtelling og konfetti.
  const [fase, setFase] = useState<'trommer' | 'vis' | 'ferdig'>(() => {
    try {
      return sessionStorage.getItem(`tavla.julebrus.sett.${t.kode}.${r.nr}`) ? 'ferdig' : 'trommer'
    } catch {
      return 'trommer'
    }
  })
  const [tall, setTall] = useState(3)
  useEffect(() => {
    if (fase !== 'trommer') return
    try {
      sessionStorage.setItem(`tavla.julebrus.sett.${t.kode}.${r.nr}`, '1')
    } catch {
      /* ignorer */
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setFase('vis')
    const a = setTimeout(() => setTall(2), 700)
    const b = setTimeout(() => setTall(1), 1400)
    const c = setTimeout(() => setFase('vis'), 2100)
    return () => [a, b, c].forEach(clearTimeout)
  }, [fase, t.kode, r.nr])
  useEffect(() => {
    if (fase !== 'vis') return
    const id = setTimeout(() => setFase('ferdig'), 4500)
    return () => clearTimeout(id)
  }, [fase])
  const navn = (id: number) => t.deltakere.find((d) => d.id === id)?.navn ?? '?'

  if (fase === 'trommer') {
    return (
      <section style={{ ...KORT, textAlign: 'center', display: 'grid', gap: 12, minHeight: 360, alignContent: 'center' }}>
        <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.2em', fontSize: stor ? '1.6rem' : '.85rem' }}>ALLE HAR STEMT! 🥁</div>
        <Glass storrelse={stor ? Math.round(Math.min(window.innerHeight * 0.24, 280)) : 100} rist />
        <div key={tall} className="jb-tall" style={{ font: `900 ${stor ? '9rem' : '5rem'}/1 var(--font-display, inherit)`, color: GULL, textShadow: `0 0 30px ${GULL}` }}>
          {tall}
        </div>
        <p style={{ ...dempet, margin: 0, fontSize: stor ? '1.8rem' : undefined }}>{r.navn ? `${U().stor} ${r.nr} var …` : `${U().stor} ${r.nr} fikk …`}</p>
      </section>
    )
  }

  const animer = fase === 'vis'
  return (
    <section className={[animer ? 'jb-avslor' : '', bilde ? 'jb-med-bilde' : ''].join(' ').trim() || undefined} style={{ ...KORT, textAlign: 'center', display: 'grid', gap: 12, border: `1px solid ${GULL}`, boxShadow: `0 0 60px rgba(245,196,81,.25)`, position: 'relative', overflow: 'hidden', isolation: 'isolate' }}>
      {bilde && (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -2, pointerEvents: 'none' }}>
          <div className={animer ? 'jb-bakgrunn' : undefined} style={{ position: 'absolute', inset: -20, backgroundImage: `url(${bilde})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(3px) saturate(1.2)', opacity: 0.5 }} />
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 45%, rgba(5,24,17,.35), rgba(5,24,17,.88) 75%)' }} />
        </div>
      )}
      {animer && <Konfetti />}
      {animer && <div className="jb-straaler" aria-hidden="true" />}
      <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.2em', fontSize: stor ? '1.3rem' : '.85rem' }}>{r.navn ? `${U().stor.toUpperCase()} ${r.nr} VAR …` : 'ALLE HAR STEMT!'}</div>
      {bilde && (
        <img
          src={bilde}
          alt=""
          className={animer ? 'jb-pop' : undefined}
          style={{ justifySelf: 'center', width: stor ? '9rem' : 96, height: stor ? '9rem' : 96, objectFit: 'cover', borderRadius: 20, border: `3px solid ${GULL}`, boxShadow: '0 10px 30px rgba(0,0,0,.45)', background: '#fff', animationDelay: '300ms' }}
        />
      )}
      <h2 className={animer ? 'jb-glans jb-flipp' : 'jb-glans'} style={{ margin: 0, font: '900 clamp(2.2rem, 9vw, 3.6rem)/1.05 var(--font-display, inherit)' }}>
        {brusNavn(r)}
      </h2>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: 10 }}>
        <span style={{ font: '900 clamp(3rem, 12vw, 4.5rem)/1 var(--font-display, inherit)', color: karakterFarge(s) }}>{animer ? <Opptelling til={s} /> : formatSnitt(s)}</span>
        <span style={dempet}>i snitt</span>
      </div>
      {plass > 0 && (
        <p className={animer ? 'jb-inn' : undefined} style={{ margin: 0, fontWeight: 700, animationDelay: '900ms' }}>
          {plass === 1 ? '👑 Ligger på 1. plass!' : `Plass ${plass} av ${toppliste(t).length} så langt`}
        </p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {[...stemmer]
          .sort((a, b) => b.k - a.k)
          .map((x, i) => (
            <span
              key={x.d}
              className={animer ? 'jb-pop' : undefined}
              style={{ ...chip, animationDelay: `${1100 + i * 120}ms`, background: `${karakterFarge(x.k)}59`, borderColor: karakterFarge(x.k) }}
            >
              {navn(x.d)} <b style={{ marginLeft: 4 }}>{x.k}</b>
            </span>
          ))}
      </div>
      <p style={{ ...dempet, margin: 0 }}>Venter på neste {U().en} fra verten … 🎄</p>
    </section>
  )
}

/** Vertens hemmelige brusliste (hentes på nytt når testen endrer seg). */
function useSorter(t: Tilstand, vert: string) {
  const [sorter, setSorter] = useState<api.Sort[] | null>(null)
  const [teller, setTeller] = useState(0)
  useEffect(() => {
    let aktiv = true
    api
      .sorter(t.kode, vert)
      .then((s) => aktiv && s.ok && setSorter(s.sorter))
      .catch(() => {})
    return () => {
      aktiv = false
    }
  }, [t.kode, vert, t.versjon, teller])
  return { sorter, last: () => setTeller((x) => x + 1) }
}

function Server({ t, plass, oppdater }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void }) {
  const [navn, setNavn] = useState('')
  const [valgt, setValgt] = useState<string | null>(null)
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  const [skriv, setSkriv] = useState(false)
  const { sorter, last } = useSorter(t, plass.vert!)
  const nr = t.runder.length + 1
  async function send(n: string) {
    if (!n) return setFeil(`Velg eller skriv hvilken ${U().en} du serverer (bare du ser det).`)
    setJobber(true)
    setFeil('')
    try {
      const s = await api.nyRunde(t.kode, plass.vert!, n)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      setNavn('')
      setValgt(null)
      oppdater()
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  const harListe = !!sorter && sorter.length > 0
  return (
    <section style={{ ...KORT, border: `1px dashed ${GULL}`, display: 'grid', gap: 12 }}>
      <div>
        <h2 style={h2}>⭐ Server {U().en} {nr}</h2>
        <p style={{ ...dempet, margin: 0 }}>{harListe ? `Trykk på ${U().den} du skjenker nå. Bare du ser lista.` : `Skriv inn alle ${U().alle} dere har først (gjerne med bilde av etiketten), så trykker du bare på den du skjenker.`}</p>
      </div>
      <Brusliste t={t} plass={plass} sorter={sorter} last={last} valgt={valgt} velg={(n) => setValgt((v) => (v === n ? null : n))} />
      {valgt && (
        <button onClick={() => send(valgt)} disabled={jobber} className="jb-pop" style={{ ...knapp(GULL, '#3a2500'), fontSize: '1.15rem', padding: 16 }}>
          {jobber ? 'Skjenker …' : `Server ${valgt} som ${U().en} ${nr} ${U().ikon}`}
        </button>
      )}
      {!skriv ? (
        <button onClick={() => setSkriv(true)} style={{ ...knapp('transparent', 'rgba(255,255,255,.8)'), padding: '6px 0', justifySelf: 'start', fontSize: '.95rem', textDecoration: 'underline' }}>
          Server noe som ikke står på lista
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(rensNavn(navn, 40))
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder={U().eksempel} maxLength={40} aria-label={`Hvilken ${U().en}`} autoComplete="off" style={felt} />
          <button type="submit" disabled={jobber} style={knapp(GULL, '#3a2500')}>
            {jobber ? 'Skjenker …' : `Server ${U().en} ${nr} ${U().ikon}`}
          </button>
        </form>
      )}
      {feil && <Feil>{feil}</Feil>}
    </section>
  )
}

/** Vertens brusliste: legg til, ta bilde av logoen, endre og slett. Med velg: trykk for å velge hva som serveres. */
function Brusliste({
  t,
  plass,
  sorter,
  last,
  valgt,
  velg,
}: {
  t: Tilstand
  plass: api.MinPlass
  sorter: api.Sort[] | null
  last: () => void
  valgt?: string | null
  velg?: (navn: string) => void
}) {
  const [redigerer, setRedigerer] = useState<api.Sort | 'ny' | null>(null)
  if (!sorter) return <p style={{ ...dempet, margin: 0 }}>Henter bruslista …</p>
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 140px), 1fr))', gap: 8 }}>
        {sorter.map((b) => {
          const er = valgt === b.navn
          const servert = b.servert.length > 0
          return (
            <div key={b.id} style={{ position: 'relative' }}>
              <button
                onClick={() => (velg ? velg(b.navn) : setRedigerer(b))}
                aria-pressed={velg ? er : undefined}
                style={{
                  all: 'unset',
                  boxSizing: 'border-box',
                  width: '100%',
                  cursor: 'pointer',
                  display: 'grid',
                  gap: 6,
                  justifyItems: 'center',
                  textAlign: 'center',
                  padding: '10px 8px',
                  borderRadius: 16,
                  background: er ? 'rgba(245,196,81,.22)' : 'rgba(255,255,255,.07)',
                  border: `2px solid ${er ? GULL : 'rgba(255,255,255,.14)'}`,
                  opacity: servert && !er ? 0.55 : 1,
                  transition: 'transform .15s, background .2s',
                  transform: er ? 'scale(1.03)' : undefined,
                }}
              >
                {b.bilde ? (
                  <img src={b.bilde} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 14, background: '#fff' }} />
                ) : (
                  <span style={{ width: 64, height: 64, display: 'grid', placeItems: 'center', fontSize: '2rem', borderRadius: 14, background: 'rgba(255,255,255,.08)' }} aria-hidden="true">
                    {U().ikon}
                  </span>
                )}
                <span style={{ fontWeight: 800, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{b.navn}</span>
                {servert && <span style={{ fontSize: '.78rem', color: GULL }}>✓ servert som {U().en} {b.servert.join(', ')}</span>}
              </button>
              {velg && (
                <button
                  onClick={() => setRedigerer(b)}
                  aria-label={`Endre ${b.navn}`}
                  style={{ position: 'absolute', top: 4, right: 4, border: 0, borderRadius: 99, width: 30, height: 30, background: 'rgba(0,0,0,.45)', color: '#fff', cursor: 'pointer', fontSize: '.85rem' }}
                >
                  ✏️
                </button>
              )}
            </div>
          )
        })}
        <button
          onClick={() => setRedigerer('ny')}
          style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'grid', placeItems: 'center', gap: 4, padding: '10px 8px', minHeight: 120, borderRadius: 16, border: '2px dashed rgba(255,255,255,.3)', color: 'rgba(255,255,255,.85)', fontWeight: 800, textAlign: 'center' }}
        >
          <span style={{ fontSize: '1.8rem' }} aria-hidden="true">
            ＋
          </span>
          Legg til {U().en}
        </button>
      </div>
      {redigerer && (
        <RedigerSort
          t={t}
          plass={plass}
          sort={redigerer === 'ny' ? null : redigerer}
          lukk={() => setRedigerer(null)}
          lagret={last}
        />
      )}
    </div>
  )
}

function BruslisteSeksjon({ t, plass }: { t: Tilstand; plass: api.MinPlass }) {
  const { sorter, last } = useSorter(t, plass.vert!)
  return (
    <section style={{ ...KORT, display: 'grid', gap: 10 }}>
      <div>
        <h2 style={h2}>{U().ikon} {U().alle[0].toUpperCase() + U().alle.slice(1)} i kveld ({sorter?.length ?? 0})</h2>
        <p style={{ ...dempet, margin: 0 }}>Skriv inn alle {U().alle} før dere starter, og ta gjerne bilde av etikettene. Bare du ser lista. Når du serverer, trykker du bare på riktig {U().en} under «Smak».</p>
      </div>
      {katalogFor(U().type).length > 0 && <Katalogvelger t={t} plass={plass} sorter={sorter} last={last} />}
      <Brusliste t={t} plass={plass} sorter={sorter} last={last} />
    </section>
  )
}

/** Hent produktbildet fra katalogen og gjør det om til en liten data-URL. Uten bilde hvis det feiler. */
async function katalogBilde(id?: string): Promise<string | null> {
  if (!id) return null
  try {
    const svar = await fetch(logoUrl(id))
    if (!svar.ok) return null
    const blob = await svar.blob()
    if (!blob.type.startsWith('image/')) return null
    return await api.krympBilde(new File([blob], 'logo.jpg', { type: blob.type }), 480)
  } catch {
    return null
  }
}

/** «Velg fra lista»: kjente sorter med logo. Trykk for å legge til; egne kan fortsatt legges til under. */
function Katalogvelger({ t, plass, sorter, last }: { t: Tilstand; plass: api.MinPlass; sorter: api.Sort[] | null; last: () => void }) {
  const [apen, setApen] = useState(false)
  const [sok, setSok] = useState('')
  const [jobber, setJobber] = useState<string | null>(null)
  const [feil, setFeil] = useState('')
  const har = new Set((sorter ?? []).map((s) => s.navn.toLowerCase()))
  const liste = sokKatalog(katalogFor(U().type), sok)
  useEffect(() => {
    if (!apen) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setApen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [apen])

  async function velg(v: Katalogvare) {
    if (har.has(v.navn.toLowerCase()) || jobber) return
    setJobber(v.navn)
    setFeil('')
    try {
      const bilde = await katalogBilde(v.bilde)
      const s = await api.lagreSort(t.kode, plass.vert!, null, v.navn, bilde)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      last()
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(null)
    }
  }

  if (!apen) {
    return (
      <button onClick={() => setApen(true)} style={{ ...knapp(GULL, '#3a2500'), justifySelf: 'start' }}>
        📋 Velg fra lista ({katalogFor(U().type).length} {U().flere})
      </button>
    )
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="Velg fra lista" onClick={() => setApen(false)} style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(3,14,10,.78)', display: 'grid', placeItems: 'center', padding: 12 }}>
      <div className="jb-pop" onClick={(e) => e.stopPropagation()} style={{ ...KORT, background: '#0f3326', width: 'min(640px, 100%)', maxHeight: 'calc(100dvh - 24px)', display: 'grid', gridTemplateRows: 'auto auto minmax(0, 1fr) auto', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ ...h2, margin: 0, flex: 1 }}>📋 Velg {U().alle}</h2>
          <button onClick={() => setApen(false)} style={knapp('rgba(255,255,255,.12)', '#fff')}>
            Ferdig
          </button>
        </div>
        <input value={sok} onChange={(e) => setSok(e.target.value)} placeholder="Søk: navn, bryggeri, butikk eller sted" aria-label="Søk i lista" style={{ ...felt, flex: 'none' }} />
        <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 10, paddingBottom: 4 }}>
          {liste.map((v) => {
            const valgt = har.has(v.navn.toLowerCase())
            return (
              <button
                key={v.navn}
                onClick={() => velg(v)}
                disabled={valgt || jobber !== null}
                aria-pressed={valgt}
                style={{
                  all: 'unset',
                  boxSizing: 'border-box',
                  cursor: valgt ? 'default' : 'pointer',
                  display: 'grid',
                  justifyItems: 'center',
                  alignContent: 'start',
                  gap: 6,
                  padding: 8,
                  borderRadius: 16,
                  textAlign: 'center',
                  background: valgt ? 'rgba(60,196,111,.18)' : '#0b2e22',
                  border: `2px solid ${valgt ? GRONN : '#1a5541'}`,
                  opacity: jobber && jobber !== v.navn ? 0.6 : 1,
                }}
              >
                <span style={{ width: 84, height: 84, borderRadius: 12, background: '#fff', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
                  {v.bilde ? <img src={logoUrl(v.bilde)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ fontSize: '2rem' }}>{U().ikon}</span>}
                </span>
                <span style={{ fontWeight: 800, fontSize: '.85rem', lineHeight: 1.15 }}>{v.navn}</span>
                <span style={{ fontSize: '.7rem', lineHeight: 1.2, opacity: 0.7 }}>{v.fra}</span>
                <span style={{ fontSize: '.75rem', fontWeight: 800, color: valgt ? GRONN : GULL }}>{jobber === v.navn ? 'Legger til …' : valgt ? '✓ Lagt til' : '＋ Legg til'}</span>
              </button>
            )
          })}
          {liste.length === 0 && <p style={{ ...dempet, gridColumn: '1 / -1' }}>Fant ingen. Lukk lista og bruk «Legg til {U().en}» for å skrive inn din egen.</p>}
        </div>
        {feil ? <Feil>{feil}</Feil> : <p style={{ ...dempet, margin: 0, fontSize: '.85rem' }}>Finner du den ikke? Lukk lista og trykk «Legg til {U().en}» for å legge inn din egen.</p>}
      </div>
    </div>
  )
}

/** Legg til eller endre én brus: navn og bilde av logoen (kamera eller bildebibliotek). */
function RedigerSort({ t, plass, sort, lukk, lagret }: { t: Tilstand; plass: api.MinPlass; sort: api.Sort | null; lukk: () => void; lagret: () => void }) {
  const [navn, setNavn] = useState(sort?.navn ?? '')
  const [bilde, setBilde] = useState<string | null>(null)
  const [fjern, setFjern] = useState(false)
  const [feil, setFeil] = useState('')
  const [jobber, setJobber] = useState(false)
  const [slett, setSlett] = useState(false)
  const kamera = useRef<HTMLInputElement>(null)
  const galleri = useRef<HTMLInputElement>(null)
  const vist = bilde ?? (fjern ? null : (sort?.bilde ?? null))
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && lukk()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [lukk])
  async function valgtFil(f: File | undefined) {
    if (!f) return
    setFeil('')
    try {
      setBilde(await api.krympBilde(f))
      setFjern(false)
    } catch {
      setFeil('Klarte ikke å lese bildet. Prøv et annet.')
    }
  }
  async function lagre(neste: boolean) {
    const n = rensNavn(navn, 40)
    if (!n) return setFeil(`Skriv navnet på ${U().den}.`)
    setJobber(true)
    setFeil('')
    try {
      const s = await api.lagreSort(t.kode, plass.vert!, sort?.id ?? null, n, bilde, fjern)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      lagret()
      if (neste && !sort) {
        setNavn('')
        setBilde(null)
      } else lukk()
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  async function slettDen() {
    if (!sort) return
    setJobber(true)
    const s = await api.slettSort(t.kode, plass.vert!, sort.id).catch(() => null)
    setJobber(false)
    if (!s?.ok) return setFeil(feilmelding(s?.feil))
    lagret()
    lukk()
  }
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={sort ? `Endre ${sort.navn}` : `Legg til ${U().en}`} onClick={lukk} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(2,8,20,.75)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <div className="jb-pop" onClick={(e) => e.stopPropagation()} style={{ ...KORT, background: '#0f3326', width: 'min(460px, 100%)', display: 'grid', gap: 14 }}>
        <h2 style={{ ...h2, margin: 0 }}>{sort ? `✏️ Endre ${U().en}` : `${U().ikon} Legg til ${U().en}`}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            lagre(false)
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          <input value={navn} onChange={(e) => setNavn(e.target.value)} placeholder={U().eksempel} maxLength={40} aria-label={`Navn på ${U().den}`} autoComplete="off" autoFocus={!sort} style={{ ...felt, flex: 'none' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
            <div style={{ width: 110, height: 110, borderRadius: 18, overflow: 'hidden', display: 'grid', placeItems: 'center', background: vist ? '#fff' : 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.2)' }}>
              {vist ? <img src={vist} alt="Logoen" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '2.6rem' }} aria-hidden="true">{U().ikon}</span>}
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              <button type="button" onClick={() => kamera.current?.click()} style={knapp(ROD, '#fff')}>
                📷 {vist ? 'Ta nytt bilde' : 'Ta bilde av logoen'}
              </button>
              <button type="button" onClick={() => galleri.current?.click()} style={{ ...knapp('rgba(255,255,255,.12)', '#fff'), fontSize: '.95rem', padding: '10px 14px' }}>
                🖼️ Velg fra bilder
              </button>
              {vist && (
                <button
                  type="button"
                  onClick={() => {
                    setBilde(null)
                    setFjern(true)
                  }}
                  style={{ ...knapp('transparent', 'rgba(255,255,255,.75)'), fontSize: '.9rem', padding: '4px 0', textDecoration: 'underline' }}
                >
                  Fjern bildet
                </button>
              )}
            </div>
          </div>
          <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (valgtFil(e.target.files?.[0]), (e.target.value = ''))} />
          <input ref={galleri} type="file" accept="image/*" hidden onChange={(e) => (valgtFil(e.target.files?.[0]), (e.target.value = ''))} />
          <p style={{ ...dempet, margin: 0, fontSize: '.88rem' }}>Bildet er hemmelig til testen er avsluttet. Da vises det i resultatene og som en liten miniatyr i listene.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="submit" disabled={jobber} style={knapp(GULL, '#3a2500')}>
              {jobber ? 'Lagrer …' : 'Lagre'}
            </button>
            {!sort && (
              <button type="button" disabled={jobber} onClick={() => lagre(true)} style={knapp('rgba(255,255,255,.12)', '#fff')}>
                Lagre og legg til neste
              </button>
            )}
            <button type="button" onClick={lukk} style={knapp('transparent', '#fff')}>
              Avbryt
            </button>
          </div>
        </form>
        {sort &&
          (!slett ? (
            <button onClick={() => setSlett(true)} style={{ ...knapp('transparent', '#ff8a94'), padding: '4px 0', justifySelf: 'start', fontSize: '.9rem', textDecoration: 'underline' }}>
              Slett fra lista
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>Slette {sort.navn} fra lista?{sort.servert.length ? ' Runden som er servert, beholdes.' : ''}</span>
              <button onClick={slettDen} disabled={jobber} style={{ ...knapp(ROD, '#fff'), padding: '8px 14px' }}>
                Ja, slett
              </button>
            </div>
          ))}
        {feil && <Feil>{feil}</Feil>}
      </div>
    </div>,
    document.body,
  )
}

/** Verten avslutter testen. To trykk, så ingen gjør det ved et uhell. */
function Avslutt({ t, plass, oppdater }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void }) {
  const [sikker, setSikker] = useState(false)
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState('')
  const aktiv = aktivRunde(t)
  const antall = t.runder.filter((r) => r.avslort).length + (aktiv ? 1 : 0)
  async function avslutt() {
    setJobber(true)
    setFeil('')
    try {
      const s = await api.avslutt(t.kode, plass.vert!, true)
      if (!s.ok) return setFeil(feilmelding(s.feil))
      oppdater()
    } catch {
      setFeil(feilmelding(null))
    } finally {
      setJobber(false)
    }
  }
  return (
    <section style={{ ...KORT, padding: 14, display: 'grid', gap: 10 }}>
      {!sikker ? (
        <button onClick={() => setSikker(true)} style={{ ...knapp('rgba(255,255,255,.1)', '#fff'), border: '1px solid rgba(255,255,255,.25)' }}>
          🏁 Avslutt testen og vis resultatene
        </button>
      ) : (
        <>
          <h2 style={{ ...h2, margin: 0 }}>🏁 Avslutte testen?</h2>
          <p style={{ ...dempet, margin: 0 }}>
            Alle får opp sluttresultatet med all statistikk etter {antall} {U().flere}.
            {aktiv ? ` ${U().stor} ${aktiv.nr} avsluttes med karakterene som er gitt.` : ''} Da får alle se hva som var hva. Du kan åpne testen igjen etterpå.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={avslutt} disabled={jobber} style={knapp(ROD, '#fff')}>
              {jobber ? 'Avslutter …' : 'Ja, avslutt 🏆'}
            </button>
            <button onClick={() => setSikker(false)} style={knapp('transparent', '#fff')}>
              Avbryt
            </button>
          </div>
        </>
      )}
      {feil && <Feil>{feil}</Feil>}
    </section>
  )
}

// ---------------- Inviter-fanen ----------------

function Inviter({ t, plass, oppdater }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void }) {
  const url = joinUrl(t.kode)
  const [kopiert, setKopiert] = useState(false)
  const [nyttNavn, setNyttNavn] = useState('')
  const [feil, setFeil] = useState('')
  const erVert = !!plass.vert
  async function leggTil() {
    const n = rensNavn(nyttNavn)
    if (!n) return setFeil(feilmelding('navn'))
    setFeil('')
    const s = await api.vertLeggTil(t.kode, plass.vert!, n).catch(() => null)
    if (!s?.ok) return setFeil(feilmelding(s?.feil))
    setNyttNavn('')
    oppdater()
  }
  async function del() {
    try {
      if (navigator.share) await navigator.share({ title: U().tittel, text: `Bli med på ${U().tittel.toLowerCase()}en!`, url })
      else {
        await navigator.clipboard.writeText(url)
        setKopiert(true)
      }
    } catch {
      /* avbrutt */
    }
  }
  async function veksle(id: number, aktiv: boolean) {
    await api.settAktiv(t.kode, plass.vert!, id, aktiv).catch(() => null)
    oppdater()
  }
  async function settMed(id: number, med: boolean, navn: string) {
    if (!med && !confirm(`Ta ${navn} bort fra testen? Karakterene til ${navn} telles ikke med i snittet før du tar ${navn} med igjen.`)) return
    const s = await api.settMed(t.kode, plass.vert!, id, med).catch(() => null)
    if (!s?.ok) setFeil(feilmelding(s?.feil))
    oppdater()
  }
  const med = t.deltakere.filter(erMed)
  const ikkeMed = t.deltakere.filter((d) => !erMed(d))
  const liten: CSSProperties = { ...knapp('rgba(255,255,255,.12)', '#fff'), padding: '6px 12px', fontSize: '.9rem' }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <section style={{ ...KORT, textAlign: 'center', display: 'grid', gap: 12, justifyItems: 'center' }}>
        <h2 style={h2}>📱 Skann for å bli med</h2>
        <div style={{ background: '#fff', padding: 16, borderRadius: 22, boxShadow: `0 0 0 6px ${ROD}, 0 0 0 12px ${GULL}, 0 20px 50px rgba(0,0,0,.5)` }}>
          <QRCodeSVG value={url} size={Math.min(300, window.innerWidth - 110)} level="M" fgColor="#0b2a1f" />
        </div>
        <div style={{ font: '900 2.6rem/1 var(--font-display, inherit)', letterSpacing: '.3em', color: GULL, marginTop: 8 }}>{t.kode}</div>
        <p style={{ ...dempet, margin: 0, wordBreak: 'break-all' }}>{url.replace(/^https?:\/\//, '')}</p>
        <button onClick={del} style={knapp(ROD, '#fff')}>
          {kopiert ? 'Lenke kopiert ✓' : 'Del lenken'}
        </button>
      </section>
      {erVert && <BruslisteSeksjon t={t} plass={plass} />}
      <section style={KORT}>
        <h2 style={h2}>📺 Vis på TV</h2>
        <p style={dempet}>
          Åpne <b>{location.host}</b> i TV-nettleseren → {U().tittel} → «Åpne tavlevisning», og skriv koden <b style={{ color: GULL, letterSpacing: '.15em' }}>{t.kode}</b>. Eller gå rett til adressen under. TV-en blir ikke deltaker.
        </p>
        <p style={{ ...dempet, wordBreak: 'break-all', fontWeight: 700, color: '#fff' }}>{joinUrl(t.kode, true).replace(/^https?:\/\//, '')}</p>
        <a href={joinUrl(t.kode, true)} target="_blank" rel="noopener" style={{ ...knapp('rgba(255,255,255,.12)', '#fff'), display: 'inline-block', textDecoration: 'none' }}>
          Åpne tavlevisning her
        </a>
      </section>
      <section style={KORT}>
        <h2 style={h2}>
          👨‍👩‍👧‍👦 Med i testen ({aktiveDeltakere(t).length})
        </h2>
        {erVert ? (
          <>
            <p style={dempet}>
              <b>Pause:</b> har noen gått fra bordet en stund, venter ikke runden på dem, og karakterene de har gitt, telles fortsatt med.{' '}
              <b>Ta bort:</b> er noen ikke med i denne delen (f.eks. i del 2), telles karakterene deres ikke med i snittet og statistikken.
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
              {med.map((d) => (
                <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', ...chip, borderRadius: 14 }}>
                  <span style={{ opacity: d.aktiv ? 1 : 0.5 }}>
                    {!d.aktiv ? '💤' : d.telefon === false ? '📵' : '🎄'} {d.navn}
                    {d.id === plass.id ? ' (deg)' : ''}
                  </span>
                  <span style={{ display: 'flex', gap: 6 }}>
                    {d.id !== plass.id && (
                      <button onClick={() => veksle(d.id, !d.aktiv)} style={liten}>
                        {d.aktiv ? 'Pause' : 'Ta med igjen'}
                      </button>
                    )}
                    <button onClick={() => settMed(d.id, false, d.navn)} style={liten} aria-label={`Ta ${d.navn} bort fra testen`}>
                      Ta bort
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            {ikkeMed.length > 0 && (
              <>
                <h3 style={{ margin: '18px 0 6px', fontSize: '1.05rem' }}>🚪 Ikke med nå ({ikkeMed.length})</h3>
                <p style={dempet}>Karakterene deres er lagret, men telles ikke med. Tar du dem med igjen, telles de med på nytt.</p>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                  {ikkeMed.map((d) => (
                    <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, ...chip, borderRadius: 14 }}>
                      <span style={{ opacity: 0.6 }}>🚪 {d.navn}{d.id === plass.id ? ' (deg)' : ''}</span>
                      <button onClick={() => settMed(d.id, true, d.navn)} style={liten}>
                        Ta med igjen
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h3 style={{ margin: '18px 0 6px', fontSize: '1.05rem' }}>📵 Legg til noen uten telefon</h3>
            <p style={dempet}>Du gir karakter for dem under «Smak», og kan rette alle karakterer i tabellen under «Statistikk».</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                leggTil()
              }}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
            >
              <input value={nyttNavn} onChange={(e) => setNyttNavn(e.target.value)} placeholder="F.eks. Bestemor" maxLength={20} aria-label="Navn uten telefon" style={felt} />
              <button type="submit" style={knapp(GULL, '#3a2500')}>
                Legg til
              </button>
            </form>
            {feil && <div style={{ marginTop: 10 }}><Feil>{feil}</Feil></div>}
          </>
        ) : (
          <Deltakerliste t={t} />
        )}
      </section>
    </div>
  )
}

// ---------------- Statistikk ----------------

/** FLIP-animasjon: elementer med data-flip glir til ny plass når rekkefølgen endres. */
export function useFlip(avhengighet: unknown) {
  const forelder = useRef<HTMLOListElement>(null)
  const forrige = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const el = forelder.current
    if (!el) return
    const naa = new Map<string, number>()
    el.querySelectorAll<HTMLElement>('[data-flip]').forEach((barn) => {
      const id = barn.dataset.flip!
      const y = barn.getBoundingClientRect().top
      naa.set(id, y)
      const gammel = forrige.current.get(id)
      if (gammel != null && gammel !== y && barn.animate) {
        barn.animate([{ transform: `translateY(${gammel - y}px)` }, { transform: 'translateY(0)' }], { duration: 650, easing: 'cubic-bezier(.2,1.1,.3,1)' })
      }
    })
    forrige.current = naa
  }, [avhengighet])
  return forelder
}

function Statistikk({ t, plass, oppdater }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void }) {
  const liste = useMemo(() => toppliste(t), [t])
  const flip = useFlip(liste.map((b) => b.nr).join(','))
  const hoy = useMemo(() => hoydepunkter(t), [t])
  const ford = useMemo(() => fordeling(t), [t])
  const dom = useMemo(() => dommere(t).sort((a, b) => b.snitt - a.snitt), [t])
  const maksFord = Math.max(1, ...ford)

  if (liste.length === 0) {
    return (
      <section style={{ ...KORT, textAlign: 'center' }}>
        <div style={{ fontSize: '3rem' }} aria-hidden="true">
          📊
        </div>
        <h2 style={h2}>Statistikken kommer!</h2>
        <p style={dempet}>Så snart den første runden er avslørt, dukker resultatlista og morsomme utmerkelser opp her.</p>
      </section>
    )
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <section style={KORT}>
        <h2 style={h2}>🏆 Resultatliste</h2>
        <ol ref={flip} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {liste.map((b, i) => (
            <li key={b.nr} data-flip={b.nr} className="jb-inn" style={{ display: 'grid', gridTemplateColumns: '40px 1fr auto', alignItems: 'center', gap: 10, animationDelay: `${i * 60}ms` }}>
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 99,
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 900,
                  background: i === 0 ? `linear-gradient(135deg, #ffe08a, ${GULL})` : 'rgba(255,255,255,.12)',
                  color: i === 0 ? '#3a2500' : '#fff',
                }}
              >
                {i === 0 ? <span className="jb-krone">👑</span> : i + 1}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BrusMini t={t} nr={b.nr} storrelse={26} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.navn}</span>
                </div>
                <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,.1)', marginTop: 4, overflow: 'hidden' }}>
                  <div className="jb-vekst" style={{ height: '100%', width: `${b.snitt * 10}%`, background: `linear-gradient(90deg, ${karakterFarge(b.snitt)}, ${karakterFarge(Math.min(10, b.snitt + 2))})`, borderRadius: 99, transition: 'width .6s' }} />
                </div>
              </div>
              <span style={{ font: '900 1.5rem/1 var(--font-display, inherit)', color: karakterFarge(b.snitt) }}>{formatSnitt(b.snitt)}</span>
            </li>
          ))}
        </ol>
      </section>

      {hoy.length > 0 && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
          {hoy.map((h) => (
            <div key={h.tittel} className="jb-inn" style={{ ...KORT, padding: 14 }}>
              <div style={{ fontSize: '1.8rem' }} aria-hidden="true">
                {h.ikon}
              </div>
              <div style={{ fontWeight: 800, color: GULL }}>{h.tittel}</div>
              <div style={{ color: 'rgba(255,255,255,.85)' }}>{h.tekst}</div>
            </div>
          ))}
        </section>
      )}

      <section style={KORT}>
        <h2 style={h2}>🎯 Karakterene som er gitt</h2>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 130 }}>
          {ford.map((n, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
              <span style={{ fontSize: '.8rem', color: 'rgba(255,255,255,.75)' }}>{n || ''}</span>
              <div className="jb-stige" style={{ animationDelay: `${i * 50}ms`, width: '100%', height: `${(n / maksFord) * 90}%`, minHeight: n ? 4 : 0, background: karakterFarge(i + 1), borderRadius: '8px 8px 3px 3px', transition: 'height .5s' }} />
              <span style={{ fontWeight: 800 }}>{i + 1}</span>
            </div>
          ))}
        </div>
      </section>

      <AlleKarakterer t={t} plass={plass} oppdater={oppdater} />

      {dom.length > 0 && (
        <section style={KORT}>
          <h2 style={h2}>⚖️ Dommerne</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
            {dom.map((d) => (
              <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <span>
                  <b>{d.navn}</b>
                  {d.favoritt && <span style={{ color: 'rgba(255,255,255,.7)' }}> · favoritt: {d.favoritt}</span>}
                </span>
                <span style={{ fontWeight: 800, color: karakterFarge(d.snitt) }}>snitt {formatSnitt(d.snitt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Tabell med alle karakterer. Verten kan trykke på en rute for å rette. */
export function AlleKarakterer({ t, plass, oppdater }: { t: Tilstand; plass: api.MinPlass; oppdater: () => void }) {
  const [rediger, setRediger] = useState<{ r: Runde; id: number } | null>(null)
  const erVert = !!plass.vert
  const avslorte = t.runder.filter((r) => r.avslort)
  const deltakere = t.deltakere.filter(erMed)
  return (
    <>
        <section style={{ ...KORT, minWidth: 0 }}>
          <h2 style={h2}>🧾 Alle karakterer</h2>
          {erVert && <p style={dempet}>Trykk på en rute for å sette eller rette en karakter.</p>}
          {deltakere.length > 3 && <p style={{ ...dempet, fontSize: '.85rem' }}>👉 Sveip sidelengs i tabellen for å se alle.</p>}
          <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch', overscrollBehaviorX: 'contain', touchAction: 'pan-x pan-y' } as CSSProperties}>
            <table style={{ borderCollapse: 'separate', borderSpacing: 4, minWidth: '100%', fontSize: '.95rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: 4, position: 'sticky', left: 0, zIndex: 1, background: '#123d2d' }}>{U().stor}</th>
                  {deltakere.map((d) => (
                    <th key={d.id} style={{ padding: 4, fontWeight: 700, whiteSpace: 'nowrap', maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {d.navn}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {avslorte.map((r) => (
                  <tr key={r.nr}>
                    <td style={{ padding: '4px 8px 4px 4px', fontWeight: 700, whiteSpace: 'nowrap', position: 'sticky', left: 0, zIndex: 1, background: '#123d2d', maxWidth: '38vw', overflow: 'hidden', textOverflow: 'ellipsis' }}>{brusNavn(r)}</td>
                    {deltakere.map((d) => {
                      const k = karakterFra(r, d.id)
                      return (
                        <td key={d.id} style={{ textAlign: 'center', padding: 0, minWidth: 34, borderRadius: 8, fontWeight: 800, background: k ? karakterFarge(k) : 'rgba(255,255,255,.05)', color: k ? '#fff' : 'rgba(255,255,255,.3)' }}>
                          {erVert ? (
                            <button
                              onClick={() => setRediger({ r, id: d.id })}
                              aria-label={`Rett karakteren til ${d.navn} for ${brusNavn(r)}`}
                              style={{ all: 'unset', display: 'block', width: '100%', padding: '6px 4px', cursor: 'pointer', boxSizing: 'border-box' }}
                            >
                              {k ?? '–'}
                            </button>
                          ) : (
                            <div style={{ padding: '6px 4px' }}>{k ?? '–'}</div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {rediger && (
          <Rediger
            t={t}
            r={rediger.r}
            id={rediger.id}
            plass={plass}
            lukk={() => setRediger(null)}
            oppdater={oppdater}
          />
        )}
    </>
  )
}

/** Verten retter en karakter i en avslørt runde. */
function Rediger({ t, r, id, plass, lukk, oppdater }: { t: Tilstand; r: Runde; id: number; plass: api.MinPlass; lukk: () => void; oppdater: () => void }) {
  const [feil, setFeil] = useState('')
  const navn = t.deltakere.find((d) => d.id === id)?.navn ?? '?'
  const naa = karakterFra(r, id)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && lukk()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [lukk])
  async function sett(k: number | null) {
    const s = await api.vertStem(t.kode, plass.vert!, id, r.nr, k).catch(() => null)
    if (!s?.ok) return setFeil(feilmelding(s?.feil))
    oppdater()
    lukk()
  }
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Rett karakter for ${navn}`} onClick={lukk} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(2,8,20,.7)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <div className="jb-pop" onClick={(e) => e.stopPropagation()} style={{ ...KORT, background: '#0f3326', width: 'min(440px, 100%)', display: 'grid', gap: 14, textAlign: 'center' }}>
        <h2 style={{ ...h2, margin: 0 }}>
          {navn} · {brusNavn(r)}
        </h2>
        <p style={{ ...dempet, margin: 0 }}>{naa ? `Nå: ${naa}. Velg ny karakter.` : 'Ingen karakter ennå. Velg en.'}</p>
        <Karakterknapper valgt={naa} gi={sett} />
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {naa != null && (
            <button onClick={() => sett(null)} style={{ ...knapp('rgba(255,255,255,.12)', '#fff') }}>
              Fjern karakteren
            </button>
          )}
          <button onClick={lukk} style={knapp('transparent', '#fff')}>
            Avbryt
          </button>
        </div>
        {feil && <Feil>{feil}</Feil>}
      </div>
    </div>,
    document.body,
  )
}

// ---------------- Pynt ----------------

export function Feil({ children }: { children: ReactNode }) {
  return (
    <p role="alert" style={{ margin: 0, padding: '10px 14px', borderRadius: 14, background: 'rgba(224,48,63,.22)', border: '1px solid rgba(224,48,63,.6)' }}>
      {children}
    </p>
  )
}

export function Snofall({ bobler = U().type !== 'akevitt' }: { bobler?: boolean }) {
  const fnugg = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        venstre: (i * 37) % 100,
        storrelse: 4 + ((i * 7) % 8),
        tid: 9 + ((i * 13) % 12),
        forsinkelse: -((i * 17) % 20),
        drift: ((i % 5) - 2) * 18,
      })),
    [],
  )
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 0 }}>
      {Array.from({ length: bobler ? 14 : 0 }, (_, i) => (
        <span
          key={`b${i}`}
          className="jb-bakboble"
          style={{ left: `${(i * 53 + 7) % 100}%`, width: 8 + (i % 4) * 5, height: 8 + (i % 4) * 5, animationDuration: `${12 + (i % 5) * 3}s`, animationDelay: `${-((i * 11) % 15)}s` }}
        />
      ))}
      {fnugg.map((f, i) => (
        <span
          key={i}
          className="jb-sno"
          style={
            {
              left: `${f.venstre}%`,
              width: f.storrelse,
              height: f.storrelse,
              animationDuration: `${f.tid}s`,
              animationDelay: `${f.forsinkelse}s`,
              '--drift': `${f.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

export function Konfetti() {
  const biter = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        venstre: Math.random() * 100,
        farge: [GULL, ROD, GRONN, '#ffffff', '#9fe3b8'][i % 5],
        tid: 2.2 + Math.random() * 1.8,
        forsinkelse: Math.random() * 0.6,
        rotasjon: Math.random() * 720 - 360,
      })),
    [],
  )
  return createPortal(
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 30 }}>
      {biter.map((b, i) => (
        <span
          key={i}
          className="jb-konfetti"
          style={
            {
              left: `${b.venstre}%`,
              background: b.farge,
              animationDuration: `${b.tid}s`,
              animationDelay: `${b.forsinkelse}s`,
              '--rot': `${b.rotasjon}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>,
    document.body,
  )
}

export function Stil() {
  return (
    <style>{`
      .julebrus { --font-display: 'Fredoka', 'Nunito', system-ui, sans-serif; }
      .julebrus button, .julebrus input { font-family: inherit; }
      .julebrus button { transition: transform .08s, filter .15s; }
      .julebrus button:not(:disabled):hover { filter: brightness(1.06); }
      .julebrus button:not(:disabled):active { transform: translateY(4px); filter: brightness(.96); }
      .julebrus h1, .julebrus h2, .julebrus h3 { font-family: var(--font-display); font-weight: 700; }
      .jt-ordmerke { font: 700 1em/0.95 var(--font-display); color: #fffdf6; letter-spacing: -.01em; text-shadow: 0 3px 0 #062117, 0 6px 14px rgba(0,0,0,.4); }
      .julebrus button:disabled { opacity: .55; cursor: default; }
      .jt-testkort { transition: transform .15s; }
      .jt-testkort:hover { transform: translateY(-4px) rotate(-.4deg); }
      .jt-testkort:active { transform: translateY(2px); }
      .julebrus input::placeholder { color: rgba(255,255,255,.45); }
      .jb-sno { position: absolute; top: -12px; border-radius: 50%; background: rgba(255,255,255,.8); filter: blur(.5px); animation-name: jb-fall; animation-timing-function: linear; animation-iteration-count: infinite; }
      @keyframes jb-fall { to { transform: translate(var(--drift), 105vh); } }
      .jb-konfetti { position: absolute; top: -20px; width: 10px; height: 16px; border-radius: 3px; animation-name: jb-konfetti; animation-timing-function: cubic-bezier(.2,.6,.4,1); animation-fill-mode: both; }
      @keyframes jb-konfetti { to { transform: translateY(105vh) rotate(var(--rot)); opacity: .9; } }
      .jb-flyt { animation: jb-flyt 2.6s ease-in-out infinite; display: inline-block; }
      @keyframes jb-flyt { 50% { transform: translateY(-8px) rotate(-6deg); } }
      .jb-avslor { animation: jb-pop .6s cubic-bezier(.2,1.4,.4,1) both; }
      @keyframes jb-pop { from { transform: scale(.85); opacity: 0; } }
      .jb-glans { background: linear-gradient(100deg, #ffe08a 20%, #fff 40%, ${GULL} 60%, #ffe08a 80%); background-size: 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: jb-glans 3s linear infinite; }
      @keyframes jb-glans { to { background-position: -250% 0; } }
      .jb-inn { animation: jb-inn .45s ease both; }
      @keyframes jb-inn { from { transform: translateY(8px); opacity: 0; } }
      .jb-karakter { transition: transform .15s, box-shadow .2s, background .2s; }
      .jb-karakter:hover { transform: translateY(-2px); }
      .jb-karakter:active { transform: scale(.92) !important; }
      .jb-valgt { animation: jb-hopp .5s cubic-bezier(.2,1.6,.4,1) both; }
      @keyframes jb-hopp { 0% { transform: scale(.8); } 60% { transform: scale(1.18) rotate(-4deg); } 100% { transform: scale(1.08); } }
      .jb-ring { position: absolute; inset: -4px; border-radius: 20px; border: 3px solid; animation: jb-ring .7s ease-out both; pointer-events: none; }
      @keyframes jb-ring { from { opacity: 1; transform: scale(1); } to { opacity: 0; transform: scale(1.6); } }
      .jb-pop { animation: jb-pop2 .45s cubic-bezier(.2,1.6,.4,1) both; }
      @keyframes jb-pop2 { from { transform: scale(.4); opacity: 0; } }
      .jb-fane { animation: jb-fane .35s ease backwards; }
      @keyframes jb-fane { from { opacity: 0; transform: translateY(14px); } }
      .jb-skjenk { animation: jb-skjenk .7s cubic-bezier(.2,1.3,.4,1) backwards; }
      @keyframes jb-skjenk { from { opacity: 0; transform: translateY(-30px) scale(.96); } }
      .jb-vugge { animation: jb-vugge 3s ease-in-out infinite; transform-origin: 50% 100%; }
      @keyframes jb-vugge { 25% { transform: rotate(-4deg); } 75% { transform: rotate(4deg); } }
      .jb-rist { animation: jb-rist .18s linear infinite; }
      @keyframes jb-rist { 25% { transform: translate(-3px, 1px) rotate(-5deg); } 75% { transform: translate(3px, -1px) rotate(5deg); } }
      .jb-fyll { animation: jb-fyll 1.6s cubic-bezier(.3,.8,.3,1) both; transform-origin: bottom; }
      @keyframes jb-fyll { from { transform: scaleY(0); } }
      .jb-boble { position: absolute; bottom: -10px; border-radius: 50%; background: rgba(255,255,255,.75); animation-name: jb-stig; animation-iteration-count: infinite; animation-timing-function: ease-in; }
      @keyframes jb-stig { from { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } to { transform: translateY(-110px); opacity: 0; } }
      .jb-bakboble { position: absolute; bottom: -40px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.35); background: radial-gradient(circle at 30% 30%, rgba(255,255,255,.35), rgba(255,255,255,.03) 60%); animation-name: jb-bakstig; animation-iteration-count: infinite; animation-timing-function: linear; }
      @keyframes jb-bakstig { to { transform: translate(30px, -112vh); } }
      .jb-tall { animation: jb-tall .7s cubic-bezier(.2,1.5,.4,1) both; }
      @keyframes jb-tall { from { transform: scale(2.4); opacity: 0; } 70% { opacity: 1; } to { transform: scale(1); } }
      .jb-flipp { animation: jb-flipp .9s cubic-bezier(.2,1.3,.4,1) both, jb-glans 3s linear infinite; }
      @keyframes jb-flipp { from { transform: perspective(600px) rotateX(90deg) scale(.6); opacity: 0; } }
      .jb-straaler { position: absolute; left: 50%; top: 35%; width: 600px; height: 600px; margin: -300px 0 0 -300px; pointer-events: none; z-index: -1; background: repeating-conic-gradient(rgba(245,196,81,.16) 0 10deg, transparent 10deg 20deg); border-radius: 50%; mask-image: radial-gradient(circle, #000 20%, transparent 65%); -webkit-mask-image: radial-gradient(circle, #000 20%, transparent 65%); animation: jb-snurr 12s linear infinite, jb-inn .8s ease both; }
      @keyframes jb-snurr { to { transform: rotate(360deg); } }
      .jb-avslor { position: relative; overflow: hidden; isolation: isolate; }
      .jb-skimmer { background: linear-gradient(90deg, ${ROD}, ${GULL}, #fff3c4, ${GULL}, ${ROD}); background-size: 300% 100%; animation: jb-skimmer 2.5s linear infinite; }
      @keyframes jb-skimmer { to { background-position: -300% 0; } }
      .jb-vekst { transform-origin: left; animation: jb-vekst 1s cubic-bezier(.2,1,.3,1) both; }
      @keyframes jb-vekst { from { transform: scaleX(0); } }
      .jb-stige { transform-origin: bottom; animation: jb-stige .8s cubic-bezier(.2,1.2,.4,1) both; }
      @keyframes jb-stige { from { transform: scaleY(0); } }
      .jb-bakgrunn { animation: jb-bakgrunn 6s ease-out both; }
      @keyframes jb-bakgrunn { from { transform: scale(1.25); opacity: 0; } }
      .jb-krone { display: inline-block; animation: jb-krone 2.4s ease-in-out infinite; }
      @keyframes jb-krone { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-3px) rotate(-8deg); } }
      
      @keyframes jb-logo { 50% { filter: drop-shadow(0 4px 18px rgba(245,196,81,.55)) brightness(1.08); } }
      @media (prefers-reduced-motion: reduce) {
        .julebrus *, .julebrus *::before { animation: none !important; transition: none !important; }
        .jb-sno, .jb-konfetti, .jb-bakboble, .jb-boble, .jb-ring, .jb-straaler { display: none; }
      }
    `}</style>
  )
}

// ---------------- Stiler ----------------

export const h2: CSSProperties = { margin: '0 0 8px', font: '700 1.4rem/1.2 var(--font-display)' }
export const dempet: CSSProperties = { color: 'rgba(255,255,255,.72)', margin: '0 0 12px' }
export const chip: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '6px 12px',
  borderRadius: 999,
  background: '#0b2e22',
  border: '2px solid #22684f',
  color: '#fff',
  fontWeight: 700,
}
const felt: CSSProperties = {
  flex: '1 1 200px',
  minWidth: 0,
  padding: '13px 16px',
  borderRadius: 14,
  border: '2px solid #22684f',
  background: '#072319',
  color: '#fff',
  fontSize: '1.1rem',
  fontWeight: 700,
}
export function knapp(bakgrunn: string, farge: string): CSSProperties {
  const kant = SKYGGE[bakgrunn]
  return {
    padding: '13px 20px',
    borderRadius: 16,
    border: 0,
    background: kant ? `linear-gradient(180deg, color-mix(in srgb, ${bakgrunn} 78%, #fff), ${bakgrunn} 55%)` : bakgrunn,
    color: farge,
    font: '600 1.1rem/1.1 var(--font-display)',
    letterSpacing: '.01em',
    cursor: 'pointer',
    boxShadow:
      bakgrunn === 'transparent'
        ? 'none'
        : kant
          ? `0 5px 0 ${kant}, 0 10px 18px rgba(0,0,0,.3), inset 0 2px 0 rgba(255,255,255,.35)`
          : '0 4px 0 rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12)',
  }
}
