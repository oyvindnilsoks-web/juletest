// Statistikk fra avsluttede tester. Forsiden og teststartsidene viser bare «Mest populære»;
// alt annet ligger på egen side (/statistikk). Ingen navn på deltakere eller steder vises.
// Tallene kommer fra et anonymt arkiv (ingen deltakernavn), se tavla_juletest_statistikk i supabase/schema.sql.
import { useEffect, useState, type CSSProperties } from 'react'
import { formatSnitt } from '../features/test'
import { statistikk, type Statistikk } from '../lib/api'
import { finnUtgave, UTGAVER } from '../utgave'

const GULL = '#f7c843'

export function useStatistikk(type: string | null) {
  const [s, setS] = useState<Statistikk | null | 'feil'>(null)
  useEffect(() => {
    let aktiv = true
    statistikk(type)
      .then((svar) => aktiv && setS(svar.ok ? svar : 'feil'))
      .catch(() => aktiv && setS('feil'))
    return () => {
      aktiv = false
    }
  }, [type])
  return s
}

/** Rund «mynt» med et tall, som poengmerkene i spill. */
export function Mynt({ verdi, tekst, ikon }: { verdi: string; tekst: string; ikon: string }) {
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 6, minWidth: 0 }}>
      <div
        style={{
          width: 'clamp(58px, 17vw, 78px)',
          aspectRatio: '1',
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          background: 'radial-gradient(circle at 35% 30%, #fff1b8, #f7c843 45%, #c9950f 100%)',
          boxShadow: '0 5px 0 #8a6208, 0 10px 18px rgba(0,0,0,.35), inset 0 0 0 4px rgba(255,255,255,.25)',
          color: '#4a2f00',
          font: '700 clamp(1.05rem, 4.6vw, 1.4rem)/1 var(--font-display)',
          position: 'relative',
        }}
      >
        <span aria-hidden="true" style={{ position: 'absolute', top: -8, right: -6, fontSize: '1.25rem' }}>
          {ikon}
        </span>
        {verdi}
      </div>
      <div style={{ fontWeight: 800, fontSize: '.85rem', color: 'rgba(255,253,246,.8)', textAlign: 'center' }}>{tekst}</div>
    </div>
  )
}

const tall = (n: number) => n.toLocaleString('nb-NO')

export function Statistikkpanel({ type, kort }: { type: string | null; kort: CSSProperties }) {
  const s = useStatistikk(type)
  const u = type ? finnUtgave(type) : null
  if (s === 'feil') return null
  return (
    <section style={kort} aria-busy={!s}>
      <h2 style={{ margin: '0 0 4px', font: '700 1.4rem/1.2 var(--font-display)' }}>🏆 {u ? `${u.kort}-statistikk` : 'Statistikk fra alle testene'}</h2>
      <p style={{ color: 'rgba(255,253,246,.72)', margin: '0 0 18px' }}>
        {u ? `Fra alle avsluttede ${u.tittel.toLowerCase()}er.` : 'Julebrus, juleøl og akevitt til sammen.'} Ingen navn på deltakere lagres her.
      </p>
      {!s ? (
        <p style={{ margin: 0, color: 'rgba(255,253,246,.6)' }}>Henter tall …</p>
      ) : s.tester === 0 ? (
        <p style={{ margin: 0, color: 'rgba(255,253,246,.8)' }}>Ingen tester er avsluttet ennå. Den første blir historisk! ✨</p>
      ) : (
        <div style={{ display: 'grid', gap: 22 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            <Mynt verdi={tall(s.tester)} tekst="tester" ikon="🎄" />
            <Mynt verdi={tall(s.deltakere)} tekst="deltakere" ikon="🙋" />
            <Mynt verdi={tall(s.smakt)} tekst="smakt" ikon={u?.ikon ?? '🥂'} />
            <Mynt verdi={s.snitt == null ? '–' : formatSnitt(s.snitt)} tekst="snittkarakter" ikon="⭐" />
          </div>
          {s.typer && s.typer.some((t) => t.tester > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {s.typer.map((t) => {
                const tu = finnUtgave(t.type)
                return (
                  <a key={t.type} href={`/${t.type}`} style={{ ...merke, textDecoration: 'none' }}>
                    {tu?.ikon} {tu?.kort ?? t.navn}: <b>{tall(t.tester)}</b> {t.tester === 1 ? 'test' : 'tester'}
                  </a>
                )
              })}
            </div>
          )}
          {s.topp.length > 0 && (
            <div>
              <h3 style={{ margin: '0 0 10px', font: '700 1.1rem/1.2 var(--font-display)', color: GULL }}>Toppliste</h3>
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
                {s.topp.map((t, i) => (
                  <li
                    key={`${t.type}-${t.navn}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '2.2rem minmax(0, 1fr) auto',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 14,
                      background: i === 0 ? 'linear-gradient(90deg, rgba(247,200,67,.22), rgba(247,200,67,.05))' : '#0b2e22',
                      border: `2px solid ${i === 0 ? 'rgba(247,200,67,.6)' : '#1a5541'}`,
                    }}
                  >
                    <span style={{ font: '700 1.15rem/1 var(--font-display)', textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 800 }}>
                      {!u && <span aria-hidden="true">{finnUtgave(t.type)?.ikon} </span>}
                      {t.navn}
                      <span style={{ color: 'rgba(255,253,246,.6)', fontWeight: 600, fontSize: '.85rem' }}>
                        {' '}
                        · {tall(t.antall)} karakterer
                      </span>
                    </span>
                    <span style={{ font: '700 1.2rem/1 var(--font-display)', color: GULL }}>{formatSnitt(t.snitt)}</span>
                  </li>
                ))}
              </ol>
              <p style={{ margin: '10px 0 0', fontSize: '.8rem', color: 'rgba(255,253,246,.55)' }}>Med på lista etter minst 3 karakterer.</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const merke: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 14px',
  borderRadius: 999,
  background: '#0b2e22',
  border: '2px solid #22684f',
  fontWeight: 700,
}

/** Kort «Mest populære»-liste for forsiden (alle typer) eller en teststartside (én type), med lenke til all statistikk. */
export function MestPopulaere({ type, kort }: { type: string | null; kort: CSSProperties }) {
  const typer = type ? UTGAVER.filter((u) => u.type === type) : UTGAVER
  return (
    <section style={kort}>
      <h2 style={{ margin: '0 0 12px', font: '700 1.4rem/1.2 var(--font-display)' }}>🏆 Mest populære</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
        {typer.map((u) => (
          <ToppTre key={u.type} type={u.type} />
        ))}
      </div>
      <a href={type ? `/statistikk#${type}` : '/statistikk'} style={{ ...merke, marginTop: 16, textDecoration: 'none', color: '#fff' }}>
        📊 Se all statistikk →
      </a>
    </section>
  )
}

function ToppTre({ type }: { type: string }) {
  const s = useStatistikk(type)
  const u = finnUtgave(type)
  const topp = s && s !== 'feil' ? s.topp.slice(0, 3) : []
  return (
    <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
      <h3 style={{ margin: 0, font: '700 1.05rem/1.2 var(--font-display)', color: GULL }}>
        {u?.ikon} {u?.tittel}
      </h3>
      {!s ? (
        <p style={{ margin: 0, color: 'rgba(255,253,246,.6)' }}>Henter …</p>
      ) : topp.length === 0 ? (
        <p style={{ margin: 0, color: 'rgba(255,253,246,.7)', fontSize: '.95rem' }}>Ingen favoritter ennå. Bli den første! ✨</p>
      ) : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
          {topp.map((t, i) => (
            <li key={t.navn} style={{ display: 'grid', gridTemplateColumns: '1.8rem minmax(0, 1fr) auto', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 12, background: '#0b2e22', border: '2px solid #1a5541' }}>
              <span style={{ textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i]}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 800 }}>{t.navn}</span>
              <span style={{ font: '700 1.05rem/1 var(--font-display)', color: GULL }}>{formatSnitt(t.snitt)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
