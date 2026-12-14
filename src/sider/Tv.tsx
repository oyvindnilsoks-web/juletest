// Julebrustest på TV/storskjerm: skriv inn koden, så vises testen live som et dashbord.
// TV-en er bare tilskuer (ikke deltaker), så den bremser aldri avstemningen. Ingen innlogging,
// ingen skriving til serveren – den leser bare det samme som alle andre ser.
// Laget for TV-nettlesere: ingen scrolling, store tekster, fjernkontroll (piltaster + OK) og skjermen holdes våken.
import { gaTil, sti, U } from '../utgave'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  aktivRunde,
  aktiveDeltakere,
  dommere,
  formatSnitt,
  hoydepunkter,
  karakterFarge,
  KODE_MONSTER,
  rensKode,
  sisteAvslorte,
  toppliste,
  type Runde,
  type Tilstand,
} from '../features/test'
import { formatMinutter, sluttstatistikk, type Sluttstatistikk } from '../features/finale'
import { mineTester } from '../lib/api'
import { Avsloring, BrusMini, Glass, GULL, joinUrl, Konfetti, KORT, Logo, ROD, Snofall, Stil, useFlip, useJulebrus } from './Test'

const GRONN = '#2fb36b'

export default function JulebrusTv({ kode: raKode }: { kode: string }) {
  const kode = rensKode(raKode)
  useTvSkala()
  return (
    <div
      className="julebrus jb-tv"
      style={{ height: '100vh', overflow: 'hidden', color: '#fff', position: 'relative', background: 'var(--himmel)' }}
    >
      <Stil />
      <TvStil />
      <Snofall />
      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>{KODE_MONSTER.test(kode) ? <Tavle key={kode} kode={kode} /> : <Kodeinngang />}</div>
    </div>
  )
}

// ---------------- Skriv inn koden ----------------

function Kodeinngang() {
  const [kode, setKode] = useState('')
  const felt = useRef<HTMLInputElement>(null)
  const tidligere = mineTester()
  useEffect(() => felt.current?.focus(), [])
  const gaa = (k: string) => {
    if (KODE_MONSTER.test(k)) gaTil(sti(k, 'tv'))
  }
  return (
    <main style={{ height: '100%', display: 'grid', placeItems: 'center', padding: '4vh 4vw', boxSizing: 'border-box' }}>
      <div style={{ display: 'grid', gap: '3vh', justifyItems: 'center', textAlign: 'center', width: 'min(90vw, 70rem)' }}>
        <Logo />
        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: GULL, letterSpacing: '.18em' }}>📺 TAVLEVISNING</div>
        <p style={{ margin: 0, fontSize: '1.3rem', color: 'rgba(255,255,255,.8)' }}>Skriv inn koden på fire bokstaver fra verten sin telefon (under «Inviter»).</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            gaa(kode)
          }}
          style={{ display: 'flex', gap: '1.2rem', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <input
            ref={felt}
            value={kode}
            onChange={(e) => setKode(rensKode(e.target.value))}
            placeholder="KODE"
            aria-label="Kode"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="jb-tv-fokus"
            style={{
              width: '9em',
              fontSize: '3.2rem',
              fontWeight: 900,
              letterSpacing: '.3em',
              textAlign: 'center',
              textTransform: 'uppercase',
              padding: '.3em .4em',
              borderRadius: '.4em',
              border: `3px solid ${GULL}`,
              background: 'rgba(255,255,255,.08)',
              color: '#fff',
            }}
          />
          <button type="submit" disabled={!KODE_MONSTER.test(kode)} className="jb-tv-fokus" style={tvKnapp}>
            Vis live ▶
          </button>
        </form>
        {tidligere.length > 0 && (
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {tidligere.map((t) => (
              <a key={t.kode} href={sti(t.kode, 'tv')} className="jb-tv-fokus" style={{ ...tvKnapp, background: 'rgba(255,255,255,.1)', color: '#fff', textDecoration: 'none', fontSize: '1.2rem' }}>
                {t.kode}
              </a>
            ))}
          </div>
        )}
        <p style={{ margin: 0, color: 'rgba(255,255,255,.55)' }}>TV-en blir ikke med som deltaker – den bare viser testen. Bruk piltastene og OK på fjernkontrollen.</p>
        <a href={sti()} style={{ color: 'rgba(255,255,255,.6)' }} className="jb-tv-fokus">
          ← Tilbake
        </a>
      </div>
    </main>
  )
}

// ---------------- Selve tavla ----------------

/** Holder TV-skjermen våken så lenge tavla vises (der nettleseren støtter det). */
function useVaaken() {
  useEffect(() => {
    type Laas = { release: () => Promise<void> }
    let laas: Laas | null = null
    const hent = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Laas> } }).wakeLock
        if (wl && document.visibilityState === 'visible') laas = await wl.request('screen')
      } catch {
        /* ikke støttet eller avslått – helt greit */
      }
    }
    hent()
    document.addEventListener('visibilitychange', hent)
    return () => {
      document.removeEventListener('visibilitychange', hent)
      laas?.release().catch(() => {})
    }
  }, [])
}

/** Større tekst på TV: rot-skriftstørrelsen følger skjermen, så alt skalerer likt på 720p, 1080p og 4K. */
function useTvSkala() {
  useEffect(() => {
    const html = document.documentElement
    const for_ = html.style.fontSize
    html.style.fontSize = 'clamp(14px, min(1.25vw, 2.2vh), 64px)'
    return () => {
      html.style.fontSize = for_
    }
  }, [])
}

function Tavle({ kode }: { kode: string }) {
  const { t, nett, ukjent } = useJulebrus(kode, null)
  useVaaken()

  if (ukjent) {
    return (
      <main style={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '5vh' }}>
        <div style={{ display: 'grid', gap: '2rem', justifyItems: 'center' }}>
          <Logo />
          <p style={{ fontSize: '1.6rem', margin: 0 }}>Fant ingen {U().tittel.toLowerCase()} med koden {kode}.</p>
          <a href={sti('tv')} className="jb-tv-fokus" style={{ ...tvKnapp, textDecoration: 'none' }}>
            Prøv en annen kode
          </a>
        </div>
      </main>
    )
  }
  if (!t) return <p style={{ padding: '10vh', textAlign: 'center', fontSize: '2rem' }}>Kobler til {U().tittel.toLowerCase()}en {kode} … {U().ikon}</p>
  if (t.avsluttet) return <TvFinale key={t.avsluttet} t={t} />

  return (
    <div style={{ height: '100%', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', gap: '1.2vh', padding: '2vh 2.2vw 1.6vh', boxSizing: 'border-box' }}>
      <Topp t={t} nett={nett} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '2vw', minHeight: 0 }}>
        <Scene t={t} />
        <Sidepanel t={t} />
      </div>
      <Ticker t={t} />
    </div>
  )
}

function Topp({ t, nett }: { t: Tilstand; nett: 'ok' | 'feil' }) {
  const [fullskjerm, setFullskjerm] = useState(false)
  useEffect(() => {
    const f = () => setFullskjerm(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const kanFullskjerm = typeof document.documentElement.requestFullscreen === 'function'
  return (
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2vw' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.6vw', minWidth: 0 }}>
        <div className="jb-logo">
          <Logo liten bredde="min(24vw, 30rem)" />
        </div>
        <span className="jb-live" style={{ ...merke, background: nett === 'ok' ? 'rgba(224,48,63,.25)' : 'rgba(120,120,120,.35)', borderColor: nett === 'ok' ? ROD : '#888' }}>
          <span className="jb-prikk" style={{ background: nett === 'ok' ? ROD : '#aaa' }} /> {nett === 'ok' ? 'LIVE' : 'KOBLER TIL …'}
        </span>
        <span style={{ ...merke }}>👨‍👩‍👧‍👦 {aktiveDeltakere(t).length} med</span>
        <span style={{ ...merke }}>{U().ikon} {t.runder.length} {U().flere}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.2vw' }}>
        {kanFullskjerm && !fullskjerm && (
          <button className="jb-tv-fokus" onClick={() => document.documentElement.requestFullscreen().catch(() => {})} style={{ ...tvKnapp, background: 'rgba(255,255,255,.1)', color: '#fff', fontSize: '.95rem', padding: '.5em .9em' }}>
            ⛶ Fullskjerm
          </button>
        )}
        <div style={{ textAlign: 'right', lineHeight: 1.15 }}>
          <div style={{ fontSize: '.95rem', color: 'rgba(255,255,255,.75)' }}>Bli med: skann eller skriv koden</div>
          <div style={{ fontSize: '2.4rem', fontWeight: 900, letterSpacing: '.22em', color: GULL }}>{t.kode}</div>
        </div>
        <div style={{ background: '#fff', padding: '.45rem', borderRadius: '.7rem', boxShadow: `0 0 0 .25rem ${ROD}, 0 0 0 .5rem ${GULL}` }}>
          <QRCodeSVG value={joinUrl(t.kode)} size={Math.round(Math.min(window.innerHeight * 0.13, 170))} level="M" fgColor="#0b2a1f" />
        </div>
      </div>
    </header>
  )
}

/** Venstre del: det som skjer akkurat nå (venter, smaking pågår eller avsløring). */
function Scene({ t }: { t: Tilstand }) {
  const aktiv = aktivRunde(t)
  const siste = sisteAvslorte(t)
  return (
    <section style={{ ...KORT, padding: '2.2vh 2vw', display: 'grid', alignContent: 'center', minHeight: 0, overflow: 'hidden', position: 'relative' }}>
      {aktiv ? (
        <Smaking key={aktiv.nr} t={t} r={aktiv} />
      ) : siste ? (
        <div className="jb-tv-avslor" style={{ display: 'grid' }}>
          <Avsloring key={siste.nr} t={t} r={siste} stor />
        </div>
      ) : (
        <Venter t={t} />
      )}
    </section>
  )
}

function Venter({ t }: { t: Tilstand }) {
  return (
    <div className="jb-skjenk" style={{ textAlign: 'center', display: 'grid', gap: '2.4vh', justifyItems: 'center' }}>
      <div className="jb-vugge" style={{ fontSize: '6rem', display: 'inline-block' }} aria-hidden="true">
        🍾
      </div>
      <h1 style={{ margin: 0, fontSize: '3rem', fontWeight: 900 }}>Snart starter {U().tittel.toLowerCase()}en!</h1>
      <p style={{ margin: 0, fontSize: '1.4rem', color: 'rgba(255,255,255,.8)' }}>Skann QR-koden oppe til høyre og skriv fornavnet ditt.</p>
      <Navnevegg t={t} />
    </div>
  )
}

function Smaking({ t, r }: { t: Tilstand; r: Runde }) {
  const aktive = aktiveDeltakere(t)
  const stemt = aktive.filter((d) => r.stemt.includes(d.id)).length
  const andel = aktive.length ? stemt / aktive.length : 0
  const glass = Math.round(Math.min(window.innerHeight * 0.26, 300))
  return (
    <div className="jb-skjenk" style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '3vw', alignItems: 'center' }}>
      <div style={{ textAlign: 'center', display: 'grid', gap: '1.6vh', justifyItems: 'center' }}>
        <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.25em', fontSize: '1.1rem' }}>RUNDE {r.nr}</div>
        <Glass storrelse={glass} />
        <div style={{ fontSize: '3.6rem', fontWeight: 900, lineHeight: 1 }}>{U().stor} {r.nr}</div>
        <div style={{ fontSize: '1.2rem', color: 'rgba(255,255,255,.75)' }}>Hemmelig {U().en} 🤫</div>
      </div>
      <div style={{ display: 'grid', gap: '2vh', minWidth: 0 }}>
        <div style={{ fontSize: '2.2rem', fontWeight: 900, lineHeight: 1.1 }}>Smak – og gi karakter på mobilen! 📱</div>
        <div>
          <div style={{ height: '1.4rem', borderRadius: 99, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}>
            <div className="jb-skimmer" style={{ height: '100%', width: `${andel * 100}%`, transition: 'width .8s cubic-bezier(.2,1.2,.4,1)', borderRadius: 99 }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '.6rem', fontSize: '1.3rem', fontWeight: 700 }}>
            <span>
              <span key={stemt} className="jb-pop" style={{ display: 'inline-block', color: GULL, fontSize: '1.8rem' }}>
                {stemt}
              </span>{' '}
              av {aktive.length} har stemt
            </span>
            <span style={{ color: 'rgba(255,255,255,.7)' }}>{stemt === aktive.length ? 'Avsløres nå! 🥁' : 'Venter på resten …'}</span>
          </div>
        </div>
        <Navnevegg t={t} runde={r} />
      </div>
    </div>
  )
}

/** Store navnelapper. Ved smaking: grønn med ✅ når personen har stemt (ikke hva de stemte). */
function Navnevegg({ t, runde }: { t: Tilstand; runde?: Runde }) {
  const liste = t.deltakere.filter((d) => d.aktiv)
  const stor = liste.length <= 8
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.8rem', justifyContent: runde ? 'flex-start' : 'center' }}>
      {liste.map((d, i) => {
        const stemt = runde?.stemt.includes(d.id)
        return (
          <span
            key={`${d.id}-${stemt ? 'ja' : 'nei'}`}
            className={stemt ? 'jb-pop' : 'jb-inn'}
            style={{
              animationDelay: stemt ? '0ms' : `${i * 60}ms`,
              padding: stor ? '.55em 1em' : '.4em .75em',
              borderRadius: 999,
              fontSize: stor ? '1.5rem' : '1.1rem',
              fontWeight: 800,
              background: stemt ? 'rgba(47,179,107,.3)' : 'rgba(255,255,255,.08)',
              border: `2px solid ${stemt ? GRONN : 'rgba(255,255,255,.18)'}`,
              boxShadow: stemt ? `0 0 1.2rem rgba(47,179,107,.45)` : 'none',
            }}
          >
            {runde ? (stemt ? '✅ ' : '⏳ ') : d.telefon === false ? '📵 ' : '🎄 '}
            {d.navn}
          </span>
        )
      })}
    </div>
  )
}

/** Høyre del: resultatliste og en roterende utmerkelse. */
function Sidepanel({ t }: { t: Tilstand }) {
  const liste = useMemo(() => toppliste(t), [t])
  const hoy = useMemo(() => hoydepunkter(t), [t])
  const flip = useFlip(liste.map((b) => b.nr).join(','))
  const [indeks, setIndeks] = useState(0)
  useEffect(() => {
    if (hoy.length < 2) return
    const id = setInterval(() => setIndeks((i) => i + 1), 7000)
    return () => clearInterval(id)
  }, [hoy.length])
  const vist = hoy.length ? hoy[indeks % hoy.length] : null
  const maks = 8

  return (
    <aside style={{ display: 'grid', gridTemplateRows: 'minmax(0, 1fr) auto', gap: '1.6vh', minHeight: 0 }}>
      <section style={{ ...KORT, padding: '2vh 1.6vw', minHeight: 0, overflow: 'hidden' }}>
        <h2 style={{ margin: '0 0 1.4vh', fontSize: '1.7rem', fontWeight: 900 }}>🏆 Resultatliste</h2>
        {liste.length === 0 ? (
          <p style={{ fontSize: '1.3rem', color: 'rgba(255,255,255,.7)', margin: 0 }}>Lista fylles opp etter hvert som rundene avsløres. Navnene kommer til slutt.</p>
        ) : (
          <ol ref={flip} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '1.1vh' }}>
            {liste.slice(0, maks).map((b, i) => (
              <li key={b.nr} data-flip={b.nr} className="jb-inn" style={{ animationDelay: `${i * 70}ms`, display: 'grid', gridTemplateColumns: '2.6rem minmax(0, 1fr) auto', gap: '.9rem', alignItems: 'center' }}>
                <span
                  style={{
                    width: '2.4rem',
                    height: '2.4rem',
                    borderRadius: 99,
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 900,
                    fontSize: '1.15rem',
                    background: i === 0 ? `linear-gradient(135deg, #ffe08a, ${GULL})` : 'rgba(255,255,255,.12)',
                    color: i === 0 ? '#3a2500' : '#fff',
                  }}
                >
                  {i === 0 ? <span className="jb-krone">👑</span> : i + 1}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '1.3rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '.6rem' }}>
                    <BrusMini t={t} nr={b.nr} storrelse="1.9rem" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.navn}</span>
                  </div>
                  <div style={{ height: '.6rem', borderRadius: 99, background: 'rgba(255,255,255,.1)', marginTop: '.3rem', overflow: 'hidden' }}>
                    <div className="jb-vekst" style={{ height: '100%', width: `${b.snitt * 10}%`, borderRadius: 99, background: `linear-gradient(90deg, ${karakterFarge(b.snitt)}, ${karakterFarge(Math.min(10, b.snitt + 2))})`, transition: 'width .8s' }} />
                  </div>
                </div>
                <span style={{ fontSize: '2rem', fontWeight: 900, color: karakterFarge(b.snitt) }}>{formatSnitt(b.snitt)}</span>
              </li>
            ))}
          </ol>
        )}
        {liste.length > maks && <p style={{ margin: '1vh 0 0', color: 'rgba(255,255,255,.6)' }}>+ {liste.length - maks} til</p>}
      </section>
      <section style={{ ...KORT, padding: '1.8vh 1.6vw', minHeight: '7.5rem', display: 'grid', alignItems: 'center' }}>
        {vist ? (
          <div key={`${vist.tittel}-${indeks}`} className="jb-tv-bytt" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '1.2rem', alignItems: 'center' }}>
            <span style={{ fontSize: '3.4rem' }} aria-hidden="true">
              {vist.ikon}
            </span>
            <div>
              <div style={{ color: GULL, fontWeight: 900, fontSize: '1.4rem' }}>{vist.tittel}</div>
              <div style={{ fontSize: '1.3rem', color: 'rgba(255,255,255,.88)' }}>{vist.tekst}</div>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: '1.2rem', color: 'rgba(255,255,255,.7)' }}>🎖️ Utmerkelser dukker opp her: {U().kort.toLowerCase()}mester, strengeste dommer og mer.</div>
        )}
      </section>
    </aside>
  )
}

/** Rullende tekst nederst med dommernes snitt. */
function Ticker({ t }: { t: Tilstand }) {
  const dom = useMemo(() => dommere(t).sort((a, b) => b.snitt - a.snitt), [t])
  const tekst = dom.length
    ? dom.map((d) => `${d.navn}: snitt ${formatSnitt(d.snitt)}${d.favoritt ? ` · favoritt ${d.favoritt}` : ''}`).join('   ✦   ')
    : `God jul! 🎄   ✦   Smak, gi karakter og se hvilken ${U().en} som vinner   ✦   Navnene avsløres når testen er slutt`
  const varighet = Math.max(20, tekst.length * 0.22)
  return (
    <div style={{ overflow: 'hidden', borderRadius: 999, background: 'rgba(0,0,0,.28)', border: '1px solid rgba(255,255,255,.12)', padding: '.55rem 0', whiteSpace: 'nowrap', fontSize: '1.15rem' }} aria-label="Dommernes snitt">
      <div className="jb-ticker" style={{ display: 'inline-block', animationDuration: `${varighet}s` }}>
        <span style={{ paddingRight: '4rem' }}>⚖️ {tekst}</span>
        <span style={{ paddingRight: '4rem' }} aria-hidden="true">
          ⚖️ {tekst}
        </span>
      </div>
    </div>
  )
}

// ---------------- Finalen på TV ----------------

const PALL = ['linear-gradient(180deg, #ffe08a, #f5c451 55%, #c98a1c)', 'linear-gradient(180deg, #f1f4f8, #b9c2cf 60%, #7d8796)', 'linear-gradient(180deg, #f4b98a, #cd7f32 60%, #8a4f1b)']

/** Når verten har avsluttet: pall til venstre, og lysbilder med all statistikk til høyre (bytter av seg selv). */
function TvFinale({ t }: { t: Tilstand }) {
  const s = useMemo(() => sluttstatistikk(t), [t])
  const lysbilder = useMemo(() => {
    const ut: { navn: string; vis: () => JSX.Element }[] = []
    if (!s.liste.length) return ut
    ut.push({ navn: 'Resultatliste', vis: () => <TvResultat t={t} s={s} /> })
    for (let i = 0; i < s.utmerkelser.length; i += 4) {
      const del = s.utmerkelser.slice(i, i + 4)
      ut.push({ navn: 'Utmerkelser', vis: () => <TvUtmerkelser liste={del} /> })
    }
    ut.push({ navn: 'Nøkkeltall', vis: () => <TvTall s={s} /> })
    for (let i = 0; i < s.dommere.length; i += 4) {
      const del = s.dommere.slice(i, i + 4)
      ut.push({ navn: 'Dommerne', vis: () => <TvDommere s={s} del={del} fra={i} /> })
    }
    ut.push({ navn: 'Kvelden', vis: () => <TvKvelden t={t} s={s} /> })
    if (s.likest.length) ut.push({ navn: 'Smakstvillinger', vis: () => <TvPar s={s} /> })
    return ut
  }, [s])
  const [indeks, setIndeks] = useState(0)
  useEffect(() => {
    if (lysbilder.length < 2) return
    const id = setInterval(() => setIndeks((i) => (i + 1) % lysbilder.length), 11000)
    return () => clearInterval(id)
  }, [lysbilder.length])
  // Fjernkontroll: piltastene blar mellom lysbildene.
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIndeks((i) => (i + 1) % Math.max(1, lysbilder.length))
      if (e.key === 'ArrowLeft') setIndeks((i) => (i - 1 + lysbilder.length) % Math.max(1, lysbilder.length))
    }
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  }, [lysbilder.length])
  const vist = lysbilder[indeks % Math.max(1, lysbilder.length)]
  const varighet = s.tall.minutter !== null && s.tall.minutter >= 1 ? formatMinutter(s.tall.minutter) : null

  return (
    <div style={{ height: '100%', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', gap: '1.4vh', padding: '2vh 2.2vw 1.6vh', boxSizing: 'border-box' }}>
      <Konfetti />
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2vw' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.6vw', minWidth: 0 }}>
          <div className="jb-logo">
            <Logo liten bredde="min(22vw, 28rem)" />
          </div>
          <span style={{ ...merke, background: 'rgba(245,196,81,.2)', borderColor: GULL }}>🏁 Testen er avsluttet</span>
          <span style={merke}>{U().ikon} {s.tall.brus} {U().flere}</span>
          <span style={merke}>🧑‍⚖️ {s.tall.dommere} dommere</span>
          {varighet && <span style={merke}>⏱️ {varighet}</span>}
        </div>
        <div style={{ fontSize: '2.2rem', fontWeight: 900, letterSpacing: '.22em', color: GULL }}>{t.kode}</div>
      </header>
      {s.liste.length === 0 ? (
        <section style={{ ...KORT, display: 'grid', placeItems: 'center', fontSize: '2rem' }}>Ingen fikk karakter før testen ble avsluttet.</section>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.25fr)', gap: '2vw', minHeight: 0 }}>
          <section className="jb-avslor" style={{ ...KORT, padding: '2vh 1.6vw', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', minHeight: 0, border: `1px solid ${GULL}` }}>
            <div className="jb-straaler" aria-hidden="true" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: GULL, fontWeight: 800, letterSpacing: '.25em', fontSize: '1.1rem' }}>ÅRETS {U().kort.toUpperCase()}</div>
              <div className="jb-glans jb-flipp" style={{ font: '900 4.2rem/1.05 var(--font-display, inherit)', overflowWrap: 'anywhere' }}>
                {s.liste[0].navn}
              </div>
            </div>
            <TvPall t={t} liste={s.liste} />
          </section>
          <section style={{ ...KORT, padding: '2.2vh 1.8vw', minHeight: 0, overflow: 'hidden', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.4vh' }}>
              <h2 style={{ margin: 0, fontSize: '1.9rem', fontWeight: 900 }}>{vist?.navn}</h2>
              <div style={{ display: 'flex', gap: '.5rem' }} aria-hidden="true">
                {lysbilder.map((_, i) => (
                  <span key={i} style={{ width: '.8rem', height: '.8rem', borderRadius: 99, background: i === indeks % lysbilder.length ? GULL : 'rgba(255,255,255,.25)', transition: 'background .3s' }} />
                ))}
              </div>
            </div>
            <div key={indeks} className="jb-tv-bytt" style={{ minHeight: 0, overflow: 'hidden' }}>
              {vist?.vis()}
            </div>
          </section>
        </div>
      )}
      <div style={{ textAlign: 'center', color: 'rgba(255,255,255,.65)', fontSize: '1.05rem' }}>
        Hele statistikken ligger på mobilen til alle som var med · Verten kan åpne testen igjen for en del 2
      </div>
    </div>
  )
}

function TvPall({ t, liste }: { t: Tilstand; liste: Sluttstatistikk['liste'] }) {
  const rekke = [liste[1], liste[0], liste[2]]
  const hoyde = [62, 88, 44]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'end', gap: '1vw', minHeight: 0, paddingTop: '1vh' }}>
      {rekke.map((b, i) =>
        !b ? (
          <div key={i} />
        ) : (
          <div key={b.nr} style={{ display: 'grid', gap: '.8vh', justifyItems: 'center', minWidth: 0, textAlign: 'center' }}>
            <div className="jb-pop" style={{ fontSize: i === 1 ? '4rem' : '3rem', animationDelay: `${[600, 1100, 200][i]}ms` }} aria-hidden="true">
              {i === 1 ? <span className="jb-krone">👑</span> : (['🥇', '🥈', '🥉'][b.plass - 1] ?? '🏅')}
            </div>
            <BrusMini t={t} nr={b.nr} storrelse={i === 1 ? '6rem' : '4.5rem'} />
            <div className="jb-inn" style={{ fontWeight: 900, fontSize: i === 1 ? '1.8rem' : '1.4rem', lineHeight: 1.1, overflowWrap: 'anywhere', animationDelay: `${[700, 1200, 300][i]}ms` }}>
              {b.navn}
            </div>
            <div
              className="jb-stige"
              style={{
                width: '100%',
                height: `${hoyde[i] * 0.42}vh`,
                background: PALL[Math.min(b.plass, 3) - 1],
                borderRadius: '1rem 1rem .3rem .3rem',
                display: 'grid',
                alignContent: 'start',
                justifyItems: 'center',
                paddingTop: '1.2vh',
                color: '#2a1a00',
                boxShadow: 'inset 0 -1rem 2rem rgba(0,0,0,.18)',
                animationDelay: `${[400, 900, 0][i]}ms`,
              }}
            >
              <span style={{ font: '900 3rem/1 var(--font-display, inherit)' }}>{formatSnitt(b.snitt)}</span>
              <span style={{ fontWeight: 800, fontSize: '1.1rem', opacity: 0.75 }}>{b.plass}. plass</span>
            </div>
          </div>
        ),
      )}
    </div>
  )
}

function TvResultat({ t, s }: { t: Tilstand; s: Sluttstatistikk }) {
  const maks = 9
  const tett = s.liste.length > 6
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: tett ? '.8vh' : '1.4vh' }}>
      {s.liste.slice(0, maks).map((b, i) => (
        <li key={b.nr} className="jb-inn" style={{ animationDelay: `${i * 70}ms`, display: 'grid', gridTemplateColumns: '2.6rem minmax(0, 1fr) auto', gap: '.9rem', alignItems: 'center' }}>
          <span style={{ width: '2.4rem', height: '2.4rem', borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 900, fontSize: '1.15rem', background: b.plass <= 3 ? PALL[b.plass - 1] : 'rgba(255,255,255,.12)', color: b.plass <= 3 ? '#2a1a00' : '#fff' }}>{b.plass}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: tett ? '1.25rem' : '1.45rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '.6rem' }}>
              <BrusMini t={t} nr={b.nr} storrelse={tett ? '1.7rem' : '2.1rem'} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.navn}</span>
            </div>
            <div style={{ height: '.55rem', borderRadius: 99, background: 'rgba(255,255,255,.1)', margin: '.25rem 0', overflow: 'hidden' }}>
              <div className="jb-vekst" style={{ height: '100%', width: `${b.snitt * 10}%`, borderRadius: 99, background: karakterFarge(b.snitt) }} />
            </div>
            <div style={{ fontSize: '.95rem', color: 'rgba(255,255,255,.72)' }}>
              median {formatSnitt(b.median)} · {b.lavest}–{b.hoyest} · ± {formatSnitt(b.spredning)}
              {b.tiere ? ` · 💯 ${b.tiere}` : ''}
            </div>
          </div>
          <span style={{ fontSize: '2.1rem', fontWeight: 900, color: karakterFarge(b.snitt) }}>{formatSnitt(b.snitt)}</span>
        </li>
      ))}
      {s.liste.length > maks && <li style={{ color: 'rgba(255,255,255,.6)', fontSize: '1.1rem' }}>+ {s.liste.length - maks} til – se mobilen</li>}
    </ol>
  )
}

function TvUtmerkelser({ liste }: { liste: Sluttstatistikk['utmerkelser'] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: 'minmax(0, 1fr)', gap: '1.2vh 1vw', height: '100%' }}>
      {liste.map((u, i) => (
        <div key={u.tittel} className="jb-pop" style={{ animationDelay: `${i * 120}ms`, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)', borderRadius: '1rem', padding: '1.2vh 1vw', display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '1rem', alignItems: 'center', minHeight: 0, overflow: 'hidden' }}>
          <span style={{ fontSize: '2.8rem' }} aria-hidden="true">
            {u.ikon}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: GULL, fontWeight: 900, fontSize: '1.3rem' }}>{u.tittel}</div>
            <div style={{ fontSize: '1.15rem', color: 'rgba(255,255,255,.9)' }}>{u.tekst}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TvTall({ s }: { s: Sluttstatistikk }) {
  const t = s.tall
  const maks = Math.max(1, ...s.fordeling)
  const ruter = [
    ['🗳️', String(t.karakterer), 'karakterer'],
    ['📊', formatSnitt(t.snitt), 'snitt'],
    ['〰️', formatSnitt(t.median), 'median'],
    ['💯', String(t.tiere), 'tiere'],
    ['🤢', String(t.enere), 'enere'],
    ['🐌', t.minutterPerBrus !== null && t.minutterPerBrus >= 1 ? formatMinutter(t.minutterPerBrus) : '–', `per ${U().en}`],
  ]
  return (
    <div style={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', gap: '2vh', height: '100%' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '.8vw' }}>
        {ruter.map(([ikon, verdi, navn]) => (
          <div key={navn} style={{ textAlign: 'center', background: 'rgba(255,255,255,.06)', borderRadius: '1rem', padding: '1vh .4vw' }}>
            <div style={{ fontSize: '1.6rem' }}>{ikon}</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 900, color: GULL }}>{verdi}</div>
            <div style={{ color: 'rgba(255,255,255,.7)' }}>{navn}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '.6vw', minHeight: 0 }}>
        {s.fordeling.map((n, i) => (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.4vh', height: '100%', justifyContent: 'flex-end' }}>
            <span style={{ fontSize: '1.1rem', color: 'rgba(255,255,255,.8)' }}>{n || ''}</span>
            <div className="jb-stige" style={{ animationDelay: `${i * 60}ms`, width: '100%', height: `${(n / maks) * 85}%`, minHeight: n ? 6 : 0, background: karakterFarge(i + 1), borderRadius: '.6rem .6rem .2rem .2rem' }} />
            <span style={{ fontWeight: 900, fontSize: '1.3rem' }}>{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TvDommere({ s, del, fra }: { s: Sluttstatistikk; del: Sluttstatistikk['dommere']; fra: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: 'minmax(0, 1fr)', gap: '1.2vh 1vw', height: '100%' }}>
      {del.map((d, i) => (
        <div key={d.id} className="jb-inn" style={{ animationDelay: `${i * 90}ms`, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)', borderRadius: '1rem', padding: '1.2vh 1vw', minHeight: 0, overflow: 'hidden', display: 'grid', alignContent: 'center', gap: '.4vh' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem' }}>
            <b style={{ fontSize: '1.45rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {fra + i === 0 ? '🎅 ' : fra + i === s.dommere.length - 1 && s.dommere.length > 1 ? '🧐 ' : ''}
              {d.navn}
            </b>
            <span style={{ fontSize: '1.9rem', fontWeight: 900, color: karakterFarge(d.snitt) }}>{formatSnitt(d.snitt)}</span>
          </div>
          <div style={{ fontSize: '1.05rem', color: 'rgba(255,255,255,.8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            ❤️ {d.favoritt ?? '–'}
            {d.verst ? ` · 👎 ${d.verst}` : ''}
          </div>
          <div style={{ fontSize: '1rem', color: 'rgba(255,255,255,.65)' }}>
            {d.lavest}–{d.hoyest} · {d.tiere} tiere · ± {formatSnitt(d.avvik)} fra snittet{d.traffVinneren ? ' · 🔮' : ''}
          </div>
        </div>
      ))}
    </div>
  )
}

function TvKvelden({ t, s }: { t: Tilstand; s: Sluttstatistikk }) {
  const vis = s.forlop.slice(0, 10)
  const vinner = s.liste[0]?.nr
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: vis.length > 7 ? '.6vh' : '1.2vh' }}>
      {vis.map((f, i) => (
        <li key={f.nr} className="jb-inn" style={{ animationDelay: `${i * 70}ms`, display: 'grid', gridTemplateColumns: '3rem minmax(0, 1fr) 7rem 4rem', gap: '1rem', alignItems: 'center', fontSize: '1.3rem' }}>
          <span style={{ color: 'rgba(255,255,255,.6)', fontWeight: 800 }}>#{f.nr}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
              <BrusMini t={t} nr={f.nr} storrelse="1.6rem" />
              {f.nr === vinner ? '👑 ' : ''}
              {f.navn}
            </div>
            <div style={{ height: '.45rem', borderRadius: 99, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}>
              <div className="jb-vekst" style={{ height: '100%', width: `${f.snitt * 10}%`, background: karakterFarge(f.snitt), borderRadius: 99 }} />
            </div>
          </div>
          <span style={{ color: 'rgba(255,255,255,.7)', fontSize: '1.05rem' }}>{f.minutter !== null ? `⏱ ${formatMinutter(f.minutter)}` : ''}</span>
          <span style={{ fontWeight: 900, color: karakterFarge(f.snitt), textAlign: 'right' }}>{formatSnitt(f.snitt)}</span>
        </li>
      ))}
    </ol>
  )
}

function TvPar({ s }: { s: Sluttstatistikk }) {
  const kol = (tittel: string, par: Sluttstatistikk['likest']) => (
    <div style={{ display: 'grid', gap: '1.4vh', alignContent: 'start' }}>
      <div style={{ color: GULL, fontWeight: 900, fontSize: '1.5rem' }}>{tittel}</div>
      {par.map((p, i) => (
        <div key={p.a + p.b} className="jb-pop" style={{ animationDelay: `${i * 150}ms`, background: 'rgba(255,255,255,.06)', borderRadius: '1rem', padding: '1.2vh 1vw', fontSize: '1.35rem' }}>
          <b>
            {p.a} & {p.b}
          </b>
          <div style={{ fontSize: '1.05rem', color: 'rgba(255,255,255,.7)' }}>
            ± {formatSnitt(p.avstand)} per {U().en} · {p.felles} felles
          </div>
        </div>
      ))}
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5vw' }}>
      {kol('👯 Mest like smak', s.likest)}
      {kol('🙈 Aldri enige', s.ulikest)}
    </div>
  )
}

function TvStil() {
  return (
    <style>{`
      .jb-tv-fokus:focus, .jb-tv-fokus:focus-visible { outline: .3rem solid ${GULL}; outline-offset: .3rem; }
      .jb-live { display: inline-flex; align-items: center; gap: .5rem; }
      .jb-prikk { width: .8rem; height: .8rem; border-radius: 50%; display: inline-block; animation: jb-puls 1.4s ease-in-out infinite; }
      @keyframes jb-puls { 50% { transform: scale(1.5); opacity: .5; } }
      .jb-ticker { animation-name: jb-ticker; animation-timing-function: linear; animation-iteration-count: infinite; }
      @keyframes jb-ticker { to { transform: translateX(-50%); } }
      .jb-tv-bytt { animation: jb-tv-bytt .6s ease both; }
      @keyframes jb-tv-bytt { from { opacity: 0; transform: translateX(2rem); } }
      .jb-tv-avslor > section { font-size: 1.45rem; gap: 2.2vh !important; }
      .jb-tv-avslor h2 { font-size: 5.2rem !important; }
      .jb-tv-avslor > section.jb-med-bilde { gap: 1.2vh !important; font-size: 1.3rem; }
      .jb-tv-avslor .jb-med-bilde h2 { font-size: 4rem !important; }
      .jb-tv-avslor .jb-med-bilde > img { width: min(8rem, 15vh) !important; height: min(8rem, 15vh) !important; }
      .jb-tv-avslor > section { box-shadow: none !important; border: 0 !important; background: none !important; backdrop-filter: none !important; }
      @media (prefers-reduced-motion: reduce) { .jb-ticker { animation: none !important; } }
      /* Åpnet på en telefon: la tavla scrolle i stedet for å klippe. */
      @media (max-width: 760px) {
        .jb-tv { height: auto !important; min-height: 100dvh; overflow: visible !important; }
        .jb-tv > div > div { height: auto !important; }
        .jb-tv [style*="grid-template-columns: minmax(0, 1"] { grid-template-columns: minmax(0, 1fr) !important; }
      }
    `}</style>
  )
}

const merke: CSSProperties = {
  padding: '.4em .9em',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,.18)',
  background: 'rgba(255,255,255,.08)',
  fontWeight: 800,
  fontSize: '1.05rem',
  whiteSpace: 'nowrap',
}

const tvKnapp: CSSProperties = {
  padding: '.7em 1.3em',
  borderRadius: '.6em',
  border: 0,
  background: `linear-gradient(135deg, #ffe08a, ${GULL} 60%, #c9950f)`,
  color: '#3a2500',
  fontWeight: 900,
  fontSize: '1.6rem',
  cursor: 'pointer',
}
