# Juletest — instruksjoner for AI-assistenter

Blindtest-app (React + Vite + TypeScript), statisk på Netlify (juletest.netlify.app). All UI-tekst og alle identifikatorer på norsk bokmål.

- `src/utgave.ts` — utgavene (brus, øl, akevitt). Gjeldende utgave settes ved oppstart ut fra adressen (`settUtgave`), les den med `U()`.
  Konstanter på modulnivå kan ikke bruke `U()` (de evalueres før oppstart) — bruk funksjoner.
- `src/main.tsx` + `src/features/rute.ts` — ruting på sti: `/`, `/statistikk`, `/<type>`, `/<type>/tv`, `/<type>/KODE`, `/<type>/KODE/tv`.
- Forsiden og teststartsidene viser bare «Mest populære» (`MestPopulaere`). All statistikk ligger på `/statistikk` (`StatistikkSide`).
- `src/data/katalog.ts` — sortkatalogen til «Velg fra lista» (julebrus og juleøl, med `fra` og bilde-id).
- `src/features/` — ren logikk med `.test.ts` ved siden av. Ingen DOM/nettverk der.
- `src/sider/` — Hjem, Test (startside + test), Tv, Finale, Statistikk, StatistikkSide. Inline style-objekter.
- `src/lib/api.ts` — rpc mot Supabase (publiserbar nøkkel er offentlig med vilje; sikkerhet = funksjoner + RLS uten policyer).
- `supabase/schema.sql` — alle tabeller og funksjoner. Legges inn direkte i Supabase-prosjektet `ifsjiuyfblsfozmvdett`, ikke via Netlify.

## Regler

- Navnet på drikken skal ikke vises for andre enn verten før testen er avsluttet (håndheves i databasen).
- Statistikken er anonym: aldri deltakernavn i arkivtabellene eller statistikkfunksjonen.
- Deltakere kan settes på pause (`aktiv = false`: runden venter ikke, karakterene teller fortsatt) eller tas bort (`med = false`: karakterene telles ikke i snitt, statistikk og arkiv, men beholdes og teller igjen om personen tas med igjen). Filtreringen skjer i databasen (`tavla_brus_hent`, `tavla_juletest_arkiver`).
- `npm test` og `npm run build` skal være grønne før push. Jobb i branch, PR til `main`.
