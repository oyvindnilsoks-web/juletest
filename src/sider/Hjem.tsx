// Forsiden: velg juletest og se samlet (anonym) statistikk fra alle testene.
import { useEffect, type CSSProperties } from 'react'
import { UTGAVER, type Utgave } from '../utgave'
import { Statistikkpanel } from './Statistikk'
import { GULL, KORT, knapp, ROD, Snofall, Stil } from './Test'

export default function Hjem() {
  useEffect(() => {
    document.title = 'Juletest'
  }, [])
  return (
    <div className="julebrus" style={{ minHeight: '100dvh', color: '#fff', position: 'relative', overflowX: 'clip', background: 'var(--himmel)' }}>
      <Stil />
      <Snofall bobler={false} />
      <main style={{ position: 'relative', zIndex: 1, maxWidth: 980, margin: '0 auto', padding: '28px 16px 60px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 26 }}>
        <header style={{ display: 'grid', justifyItems: 'center', textAlign: 'center', gap: 6 }}>
          <img src="/maskot/juletest.webp" alt="" className="jb-flyt" style={{ width: 'min(170px, 40vw)', filter: 'drop-shadow(0 10px 14px rgba(0,0,0,.45))' }} />
          <div style={{ font: '600 .95rem/1 var(--font-display)', letterSpacing: '.35em', color: GULL }}>✦ DEN STORE ✦</div>
          <h1 className="jt-ordmerke" style={{ margin: 0, fontSize: 'clamp(3rem, 13vw, 5.4rem)' }}>
            Jule<span style={{ color: ROD }}>test</span>
          </h1>
          <p style={{ margin: '8px 0 0', maxWidth: '34rem', fontSize: '1.15rem', color: 'rgba(255,253,246,.85)' }}>
            Blindtest med familien. Smak, gi karakter fra 1 til 10, og kår årets beste. Hva som er i glasset, avsløres først helt til slutt.
          </p>
        </header>

        <nav aria-label="Velg test" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 20 }}>
          {UTGAVER.map((u, i) => (
            <Testkort key={u.type} u={u} i={i} />
          ))}
        </nav>

        <Statistikkpanel type={null} kort={KORT} />

        <section style={{ ...KORT, display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, font: '700 1.4rem/1.2 var(--font-display)' }}>🎅 Slik gjør dere</h2>
          <ol style={{ margin: 0, paddingLeft: '1.3rem', display: 'grid', gap: 6, fontSize: '1.05rem', color: 'rgba(255,253,246,.9)' }}>
            <li>Verten velger test, starter den og viser QR-koden.</li>
            <li>Alle skanner koden med telefonen og skriver fornavnet sitt.</li>
            <li>Verten skjenker i hemmelighet. Alle smaker og gir karakter.</li>
            <li>Til slutt avsløres hva som var hva, og vinneren kåres. 🏆</li>
          </ol>
        </section>

        <p style={{ margin: 0, textAlign: 'center', fontSize: '.85rem', color: 'rgba(255,253,246,.6)' }}>
          Fornavn og karakterer lagres i EU og slettes etter 90 dager. Statistikken over er anonym.
        </p>
      </main>
    </div>
  )
}

function Testkort({ u, i }: { u: Utgave; i: number }) {
  const ramme: CSSProperties = {
    ...KORT,
    position: 'relative',
    display: 'grid',
    justifyItems: 'center',
    textAlign: 'center',
    gap: 10,
    padding: '22px 18px 20px',
    textDecoration: 'none',
    color: '#fff',
    background: `radial-gradient(circle at 50% 30%, color-mix(in srgb, ${u.farge} 30%, #14493a) 0%, #0f3b2c 70%)`,
    overflow: 'hidden',
  }
  return (
    <a href={`/${u.type}`} className="jb-fane jt-testkort" style={{ ...ramme, animationDelay: `${i * 0.08}s` }}>
      {u.voksen && (
        <span style={{ position: 'absolute', top: 14, right: 14, padding: '4px 10px', borderRadius: 999, background: ROD, boxShadow: '0 3px 0 #8f1a14', font: '700 .9rem/1 var(--font-display)' }}>18+</span>
      )}
      <img src={`/maskot/${u.type}.webp`} alt="" style={{ width: 150, height: 150, objectFit: 'contain', filter: 'drop-shadow(0 10px 12px rgba(0,0,0,.45))' }} />
      <h2 style={{ margin: 0, font: '700 1.7rem/1.1 var(--font-display)' }}>{u.tittel}</h2>
      <p style={{ margin: 0, color: 'rgba(255,253,246,.78)' }}>{u.ingress}</p>
      <span style={{ ...knapp(GULL, '#3a2500'), marginTop: 6, width: '100%' }}>Start {u.ikon}</span>
    </a>
  )
}
