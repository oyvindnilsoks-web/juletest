// Utgavene av juletesten. Ny utgave = én ny oppføring her, en rad i tavla_juletest_type (supabase/schema.sql)
// og en maskot i public/maskot/<type>.webp. Alt annet (ruter, tekster, statistikk) følger av lista.

export interface Utgave {
  type: string // samme som i databasen og i adressen: /brus, /ol, /akevitt
  tittel: string // «Julebrustest»
  kort: string // «Julebrus» (appnavn på hjemskjermen)
  en: string // ubestemt entall: «brus»
  den: string // bestemt entall: «brusen»
  flere: string // ubestemt flertall: «brus»
  alle: string // bestemt flertall: «brusene»
  stor: string // «Brus» (stor forbokstav, brukes i «Brus 3»)
  eksempel: string // plassholder når verten skriver navnet
  ikon: string
  voksen: boolean // 18+
  farge: string // hovedfarge for utgaven
  ingress: string
}

export const UTGAVER: Utgave[] = [
  {
    type: 'brus',
    tittel: 'Julebrustest',
    kort: 'Julebrus',
    en: 'brus',
    den: 'brusen',
    flere: 'brus',
    alle: 'brusene',
    stor: 'Brus',
    eksempel: 'F.eks. Mack julebrus',
    ikon: '🥤',
    voksen: false,
    farge: '#e0413a',
    ingress: 'Blindtest av julebrus for hele familien.',
  },
  {
    type: 'ol',
    tittel: 'Juleøltest',
    kort: 'Juleøl',
    en: 'øl',
    den: 'ølet',
    flere: 'øl',
    alle: 'ølene',
    stor: 'Øl',
    eksempel: 'F.eks. Ringnes juleøl',
    ikon: '🍺',
    voksen: true,
    farge: '#e8a33a',
    ingress: 'Blindtest av juleøl for voksne.',
  },
  {
    type: 'akevitt',
    tittel: 'Juleakevittest',
    kort: 'Akevitt',
    en: 'akevitt',
    den: 'akevitten',
    flere: 'akevitter',
    alle: 'akevittene',
    stor: 'Akevitt',
    eksempel: 'F.eks. Gilde Juleakevitt',
    ikon: '🥃',
    voksen: true,
    farge: '#d9b25c',
    ingress: 'Blindtest av juleakevitt for voksne.',
  },
]

export function finnUtgave(type: string | undefined): Utgave | null {
  return UTGAVER.find((u) => u.type === type?.toLowerCase()) ?? null
}

// Siden viser én utgave om gangen (adressen avgjør), så den gjeldende utgaven settes én gang ved oppstart.
let gjeldende: Utgave = UTGAVER[0]

export function settUtgave(u: Utgave) {
  gjeldende = u
}

/** Utgaven som vises nå. */
export function U(): Utgave {
  return gjeldende
}

/** Stor forbokstav. */
export const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Adressen til en side i gjeldende utgave: sti('ABCD', 'tv') → /brus/ABCD/tv */
export function sti(...deler: string[]): string {
  return ['', gjeldende.type, ...deler.filter(Boolean)].join('/')
}

/** Full adresse (til QR-koder og deling). */
export function fullSti(...deler: string[]): string {
  return `${location.origin}${sti(...deler)}`
}

/** Gå til en side (hele siden lastes på nytt, så ruten alltid stemmer med adressen). */
export function gaTil(adresse: string) {
  if (location.pathname === adresse) location.reload()
  else location.assign(adresse)
}
