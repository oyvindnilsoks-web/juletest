// Egen side med all statistikken (/statistikk): alle testene samlet og hver type for seg.
// Tallene er anonyme: ingen navn på deltakere og ingen steder, bare sortene og karakterene.
import { useEffect } from 'react'
import { UTGAVER } from '../utgave'
import { Statistikkpanel } from './Statistikk'
import { KORT, Snofall, Stil } from './Test'

export default function StatistikkSide() {
  useEffect(() => {
    document.title = 'Statistikk · Juletest'
    const id = location.hash.slice(1)
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 600)
  }, [])
  return (
    <div className="julebrus" style={{ minHeight: '100dvh', color: '#fff', position: 'relative', overflowX: 'clip', background: 'var(--himmel)' }}>
      <Stil />
      <Snofall bobler={false} />
      <main style={{ position: 'relative', zIndex: 1, maxWidth: 980, margin: '0 auto', padding: '24px 16px 60px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 22 }}>
        <a href="/" style={{ color: '#fff', fontWeight: 800, textDecoration: 'none' }}>
          ← Til forsiden
        </a>
        <header>
          <h1 className="jt-ordmerke" style={{ margin: 0, fontSize: 'clamp(2.4rem, 10vw, 4rem)' }}>📊 Statistikk</h1>
          <p style={{ margin: '8px 0 0', color: 'rgba(255,253,246,.8)', fontSize: '1.05rem' }}>
            Fra alle avsluttede tester. Helt anonymt: ingen navn på deltakere og ingen steder, bare sortene og karakterene.
          </p>
        </header>
        <Statistikkpanel type={null} kort={KORT} />
        {UTGAVER.map((u) => (
          <div key={u.type} id={u.type} style={{ scrollMarginTop: 16 }}>
            <Statistikkpanel type={u.type} kort={KORT} />
          </div>
        ))}
      </main>
    </div>
  )
}
