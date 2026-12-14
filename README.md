# Juletest

Blindtest for familien i tre utgaver: **julebrus** (`/brus`), **juleøl** (`/ol`) og **juleakevitt** (`/akevitt`).
Alle utgavene bruker samme server (Supabase, EU). Forsiden (`/`) viser anonym statistikk fra alle testene til sammen,
og hver testside viser bare statistikk for sin egen type.

## Adresser

| Adresse | Hva |
|---|---|
| `/` | Forside: velg test, samlet statistikk |
| `/brus`, `/ol`, `/akevitt` | Start en test, bli med, tidligere tester, statistikk for typen |
| `/<type>/KODE` | Selve testen (deltaker eller vert) |
| `/<type>/tv`, `/<type>/KODE/tv` | Tavlevisning for TV/storskjerm (bare lesing) |

## Ny utgave

1. Legg til en oppføring i `src/utgave.ts`.
2. Legg til en rad i `tavla_juletest_type` (i `supabase/schema.sql`) og kjør SQL-en.
3. Legg maskoten i `public/maskot/<type>.webp` (+ `-192.png`, `-512.png`, `-maskert.png`) og lag `public/<type>.webmanifest`.

## Vert og passord

Verten velger selv navn og passord når testen startes (passordet lagres som bcrypt). Med navnet og passordet
finner verten igjen sine egne tester under «Tidligere tester», og med koden og passordet kan testen åpnes igjen
som vert fra en annen telefon. Ingen ser andres tester.

## Personvern

Fornavn og karakterer lagres i Supabase (EU) og slettes etter 90 dager uten bruk. Navnet på det som smakes
vises bare for verten til testen er avsluttet. Når en test avsluttes, kopieres anonyme tall (type, antall deltakere,
navn på drikken og karaktersummer) til et arkiv uten deltakernavn; det er dette statistikken bygger på.

## Utvikling

```
npm install
npm run dev      # localhost:5173
npm test         # vitest
npm run build    # tsc + vite → dist/
```

Databasen (`supabase/schema.sql`) legges inn direkte i Supabase-prosjektet (samme som Tavla), ikke via Netlify.
Den kan kjøres flere ganger.

## Sortkatalog

`src/data/katalog.ts` har 143 julebrus og 89 juleøl, hentet med Firecrawl fra julebrustest.no (også lokale
og butikkenes egne, som Coop, Rema 1000 og First Price), MENY, Oda, sesum.no (ni kjeder), Vinmonopolet og
Ølportalens juleøltest. Hver sort har `fra` (bryggeri, butikk eller sted), som også kan søkes i.
Verten trykker «📋 Velg fra lista» og legger dem inn med ett trykk; egne sorter legges fortsatt inn med
«Legg til». Har sorten `bilde` (produktnummer), hentes bildet via `/logo/<id>` (proxy i `netlify.toml` til
bilder.ngdata.no), krympes i nettleseren og lagres som et vanlig opplastet bilde, så det holdes skjult til
testen er ferdig. Akevitt har ingen katalog ennå.
