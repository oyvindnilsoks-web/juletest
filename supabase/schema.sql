-- Juletest (juletest.netlify.app): julebrus-, juleøl- og juleakevittest i Supabase-prosjektet
-- ifsjiuyfblsfozmvdett (EU). Tabellnavnene heter tavla_brus_* fordi testen startet i Tavla.
-- Egne tabeller, uavhengig av GloseMester. Kjøres direkte (SQL-editor / execute_sql).
--
-- Flyt: verten oppretter en test og får en kode (4 bokstaver) + en hemmelig vertsnøkkel.
-- Deltakerne skanner QR-koden, skriver fornavnet og får en hemmelig deltakernøkkel.
-- Verten serverer én brus om gangen (navnet holdes skjult), alle gir karakter 1–10,
-- og runden avsløres automatisk når alle aktive deltakere har stemt (eller når verten tvinger det).
-- Hvilken brus det var, vises først når verten avslutter testen.
--
-- Sikkerhet: tabellene har RLS uten policyer, så ingen kan lese eller skrive dem direkte.
-- Alt går via SECURITY DEFINER-funksjonene under. Nøklene returneres aldri fra tavla_brus_hent.
-- Enkeltkarakterer i en runde vises når runden er avslørt. Brusnavn og logo vises først når testen er avsluttet.
-- Tester som ikke er brukt på 90 dager slettes når noen oppretter en ny (så en test kan få en «del 2» senere).

create table if not exists public.tavla_brus_test (
  kode text primary key check (kode ~ '^[A-Z]{4}$'),
  vert uuid not null default gen_random_uuid(),
  versjon integer not null default 1,
  opprettet timestamptz not null default now(),
  oppdatert timestamptz not null default now()
);

-- Når verten avslutter testen, settes avsluttet. Da vises sluttresultatet for alle, og det kan ikke
-- serveres nye brus eller komme nye deltakere før verten eventuelt åpner testen igjen.
alter table public.tavla_brus_test add column if not exists avsluttet timestamptz;

-- Hvilken utgave testen hører til (brus, ol, akevitt …). Ny utgave = ny rad i tavla_juletest_type.
create table if not exists public.tavla_juletest_type (
  type text primary key check (type ~ '^[a-z]{2,20}$'),
  navn text not null
);
insert into public.tavla_juletest_type values ('brus', 'Julebrus'), ('ol', 'Juleøl'), ('akevitt', 'Juleakevitt')
  on conflict (type) do update set navn = excluded.navn;
alter table public.tavla_juletest_type enable row level security;
revoke all on public.tavla_juletest_type from anon, authenticated;
alter table public.tavla_brus_test add column if not exists type text not null default 'brus'
  references public.tavla_juletest_type (type);

-- Verten velger selv navn og passord når testen startes. Med dem finner verten igjen sine egne tester
-- (tavla_brus_tidligere) og kan åpne dem igjen fra en annen telefon (tavla_brus_ta_over).
-- eier = navnet med små bokstaver, eier_passord = bcrypt.
alter table public.tavla_brus_test add column if not exists eier text;
alter table public.tavla_brus_test add column if not exists eier_passord text;
create index if not exists tavla_brus_test_eier on public.tavla_brus_test (eier);

create table if not exists public.tavla_brus_deltaker (
  id bigint generated always as identity primary key,
  kode text not null references public.tavla_brus_test (kode) on delete cascade,
  navn text not null check (char_length(navn) between 1 and 20),
  token uuid not null default gen_random_uuid() unique,
  aktiv boolean not null default true,
  telefon boolean not null default true, -- false: verten stemmer for deltakeren
  opprettet timestamptz not null default now()
);
alter table public.tavla_brus_deltaker add column if not exists telefon boolean not null default true;
-- med = false: verten har tatt deltakeren bort (f.eks. i del 2). Karakterene beholdes, men telles ikke med
-- i snitt, statistikk eller arkiv før deltakeren eventuelt tas med igjen. Pause (aktiv = false) teller fortsatt.
alter table public.tavla_brus_deltaker add column if not exists med boolean not null default true;
create unique index if not exists tavla_brus_deltaker_navn on public.tavla_brus_deltaker (kode, lower(navn));

create table if not exists public.tavla_brus_runde (
  kode text not null references public.tavla_brus_test (kode) on delete cascade,
  nr integer not null check (nr between 1 and 60),
  navn text not null check (char_length(navn) between 1 and 40),
  avslort boolean not null default false,
  opprettet timestamptz not null default now(),
  primary key (kode, nr)
);

create table if not exists public.tavla_brus_stemme (
  kode text not null,
  nr integer not null,
  deltaker bigint not null references public.tavla_brus_deltaker (id) on delete cascade,
  karakter integer not null check (karakter between 1 and 10),
  primary key (kode, nr, deltaker),
  foreign key (kode, nr) references public.tavla_brus_runde (kode, nr) on delete cascade
);

-- Innstillinger. «startpassord» (felles passord fra før verten valgte sitt eget) brukes bare til å gi
-- eldre tester et passord, se nederst.
create table if not exists public.tavla_brus_innstilling (
  nokkel text primary key,
  verdi text not null
);
alter table public.tavla_brus_innstilling enable row level security;
revoke all on public.tavla_brus_innstilling from anon, authenticated;

alter table public.tavla_brus_test enable row level security;
alter table public.tavla_brus_deltaker enable row level security;
alter table public.tavla_brus_runde enable row level security;
alter table public.tavla_brus_stemme enable row level security;
revoke all on public.tavla_brus_test, public.tavla_brus_deltaker, public.tavla_brus_runde, public.tavla_brus_stemme from anon, authenticated;

-- Intern: renser et navn (trim, sammenhengende mellomrom, maks lengde).
create or replace function public.tavla_brus_rens(p text, maks integer)
returns text language sql immutable set search_path = public as $$
  select nullif(left(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), maks), '');
$$;
revoke all on function public.tavla_brus_rens(text, integer) from public, anon, authenticated;

-- Intern: avslører aktiv runde hvis alle aktive deltakere har stemt, og øker versjonen.
create or replace function public.tavla_brus_sjekk(p_kode text)
returns void language plpgsql security definer set search_path = public as $$
declare
  siste integer;
  aktive integer;
  stemt integer;
begin
  select max(nr) into siste from public.tavla_brus_runde where kode = p_kode and not avslort;
  if siste is not null then
    select count(*) into aktive from public.tavla_brus_deltaker where kode = p_kode and aktiv;
    select count(*) into stemt from public.tavla_brus_stemme s
      join public.tavla_brus_deltaker d on d.id = s.deltaker and d.aktiv
     where s.kode = p_kode and s.nr = siste;
    if aktive > 0 and stemt >= aktive then
      update public.tavla_brus_runde set avslort = true where kode = p_kode and nr = siste;
    end if;
  end if;
  update public.tavla_brus_test set versjon = versjon + 1, oppdatert = now() where kode = p_kode;
end;
$$;
revoke all on function public.tavla_brus_sjekk(text) from public, anon, authenticated;

drop function if exists public.tavla_brus_opprett(text);
drop function if exists public.tavla_brus_opprett(text, text);
create or replace function public.tavla_brus_opprett(p_navn text, p_passord text, p_type text default 'brus')
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 20);
  ny text;
  forsok integer := 0;
  t public.tavla_brus_test%rowtype;
  d public.tavla_brus_deltaker%rowtype;
begin
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  if char_length(coalesce(p_passord, '')) < 4 or char_length(p_passord) > 72 then
    return jsonb_build_object('ok', false, 'feil', 'passord_kort');
  end if;
  if not exists (select 1 from public.tavla_juletest_type where type = coalesce(p_type, 'brus')) then
    return jsonb_build_object('ok', false, 'feil', 'type');
  end if;
  delete from public.tavla_brus_test where oppdatert < now() - interval '90 days';
  if (select count(*) from public.tavla_brus_test where opprettet > now() - interval '1 hour') > 200 then
    return jsonb_build_object('ok', false, 'feil', 'travelt');
  end if;
  loop
    forsok := forsok + 1;
    ny := '';
    for i in 1..4 loop
      ny := ny || substr('ABCDEFGHJKLMNPRSTUVWXYZ', 1 + floor(random() * 23)::integer, 1);
    end loop;
    exit when not exists (select 1 from public.tavla_brus_test where kode = ny);
    if forsok > 20 then
      return jsonb_build_object('ok', false, 'feil', 'travelt');
    end if;
  end loop;
  insert into public.tavla_brus_test (kode, type, eier, eier_passord)
  values (ny, coalesce(p_type, 'brus'), lower(v_navn), crypt(p_passord, gen_salt('bf'))) returning * into t;
  insert into public.tavla_brus_deltaker (kode, navn) values (ny, v_navn) returning * into d;
  return jsonb_build_object('ok', true, 'kode', t.kode, 'vert', t.vert, 'id', d.id, 'token', d.token);
end;
$$;

-- p_fortsett: navnet finnes fra før (f.eks. del 2 på en ny telefon) og deltakeren vil fortsette som seg selv.
drop function if exists public.tavla_brus_bli_med(text, text);
create or replace function public.tavla_brus_bli_med(p_kode text, p_navn text, p_fortsett boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 20);
  d public.tavla_brus_deltaker%rowtype;
begin
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ukjent');
  end if;
  if exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and avsluttet is not null) then
    return jsonb_build_object('ok', false, 'feil', 'avsluttet');
  end if;
  if (select count(*) from public.tavla_brus_deltaker where kode = upper(p_kode)) >= 40 then
    return jsonb_build_object('ok', false, 'feil', 'fullt');
  end if;
  select * into d from public.tavla_brus_deltaker where kode = upper(p_kode) and lower(navn) = lower(v_navn);
  if found then
    if not coalesce(p_fortsett, false) then
      return jsonb_build_object('ok', false, 'feil', 'navn_tatt');
    end if;
    update public.tavla_brus_deltaker set aktiv = true, med = true, telefon = true where id = d.id;
    perform public.tavla_brus_sjekk(upper(p_kode));
    return jsonb_build_object('ok', true, 'id', d.id, 'token', d.token, 'navn', d.navn);
  end if;
  insert into public.tavla_brus_deltaker (kode, navn) values (upper(p_kode), v_navn) returning * into d;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true, 'id', d.id, 'token', d.token);
end;
$$;

-- Henter hele tilstanden. Med p_versjon lik gjeldende versjon svarer den bare {uendret:true},
-- så polling hvert par sekunder blir billig. p_token gir i tillegg egne karakterer (også før avsløring).
create or replace function public.tavla_brus_hent(p_kode text, p_versjon integer default 0, p_token uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t public.tavla_brus_test%rowtype;
  meg bigint;
begin
  select * into t from public.tavla_brus_test where kode = upper(p_kode);
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ukjent');
  end if;
  if p_versjon = t.versjon then
    return jsonb_build_object('ok', true, 'uendret', true, 'versjon', t.versjon);
  end if;
  select id into meg from public.tavla_brus_deltaker where kode = t.kode and token = p_token;
  return jsonb_build_object(
    'ok', true,
    'kode', t.kode,
    'versjon', t.versjon,
    'meg', meg,
    'type', t.type,
    'start', t.opprettet,
    'avsluttet', t.avsluttet,
    'deltakere', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'navn', d.navn, 'aktiv', d.aktiv, 'telefon', d.telefon, 'med', d.med) order by d.id)
        from public.tavla_brus_deltaker d where d.kode = t.kode), '[]'::jsonb),
    'runder', coalesce((
      select jsonb_agg(jsonb_build_object(
               'nr', r.nr,
               'avslort', r.avslort,
               'tid', r.opprettet,
               -- Navnet og logoen holdes hemmelig til verten avslutter testen. Før det heter rundene «Brus 1», «Brus 2» …
               'navn', case when r.avslort and t.avsluttet is not null then r.navn end,
               'bilde', case when r.avslort and t.avsluttet is not null then (
                          select (extract(epoch from b.oppdatert) * 1000)::bigint from public.tavla_brus_sort b
                           where b.kode = t.kode and lower(b.navn) = lower(r.navn) and b.bilde is not null) end,
               -- Karakterer fra deltakere som er tatt bort (med = false), er ikke med i tilstanden.
               'stemt', coalesce((select jsonb_agg(s.deltaker order by s.deltaker)
                                    from public.tavla_brus_stemme s
                                    join public.tavla_brus_deltaker d on d.id = s.deltaker and d.med
                                   where s.kode = t.kode and s.nr = r.nr), '[]'::jsonb),
               'stemmer', case when r.avslort then coalesce((
                             select jsonb_agg(jsonb_build_object('d', s.deltaker, 'k', s.karakter) order by s.deltaker)
                               from public.tavla_brus_stemme s
                               join public.tavla_brus_deltaker d on d.id = s.deltaker and d.med
                              where s.kode = t.kode and s.nr = r.nr), '[]'::jsonb) end
             ) order by r.nr)
        from public.tavla_brus_runde r where r.kode = t.kode), '[]'::jsonb),
    'mine', coalesce((
      select jsonb_object_agg(s.nr::text, s.karakter)
        from public.tavla_brus_stemme s where s.kode = t.kode and s.deltaker = meg), '{}'::jsonb)
  );
end;
$$;

-- Verten: bekrefter vertsnøkkelen og returnerer brusnavnet til runden som pågår (bare verten ser det).
create or replace function public.tavla_brus_vert(p_kode text, p_vert uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert) then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  return jsonb_build_object('ok', true, 'skjult', (
    select jsonb_object_agg(r.nr::text, r.navn) from public.tavla_brus_runde r
     where r.kode = upper(p_kode) and not r.avslort),
    'uten_telefon', coalesce((
    select jsonb_object_agg(s.deltaker::text, s.karakter)
      from public.tavla_brus_stemme s
      join public.tavla_brus_deltaker d on d.id = s.deltaker and not d.telefon
      join public.tavla_brus_runde r on r.kode = s.kode and r.nr = s.nr and not r.avslort
     where s.kode = upper(p_kode)), '{}'::jsonb));
end;
$$;

create or replace function public.tavla_brus_ny_runde(p_kode text, p_vert uuid, p_navn text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 40);
  neste integer;
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  if exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and avsluttet is not null) then
    return jsonb_build_object('ok', false, 'feil', 'avsluttet');
  end if;
  if exists (select 1 from public.tavla_brus_runde where kode = upper(p_kode) and not avslort) then
    return jsonb_build_object('ok', false, 'feil', 'pagaar');
  end if;
  select coalesce(max(nr), 0) + 1 into neste from public.tavla_brus_runde where kode = upper(p_kode);
  if neste > 60 then
    return jsonb_build_object('ok', false, 'feil', 'fullt');
  end if;
  insert into public.tavla_brus_runde (kode, nr, navn) values (upper(p_kode), neste, v_navn);
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true, 'nr', neste);
end;
$$;

create or replace function public.tavla_brus_stem(p_kode text, p_token uuid, p_nr integer, p_karakter integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  meg bigint;
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) for update;
  select id into meg from public.tavla_brus_deltaker where kode = upper(p_kode) and token = p_token and aktiv;
  if meg is null then
    return jsonb_build_object('ok', false, 'feil', 'ukjent_deltaker');
  end if;
  if p_karakter is null or p_karakter < 1 or p_karakter > 10 then
    return jsonb_build_object('ok', false, 'feil', 'karakter');
  end if;
  if not exists (select 1 from public.tavla_brus_runde where kode = upper(p_kode) and nr = p_nr and not avslort) then
    return jsonb_build_object('ok', false, 'feil', 'lukket');
  end if;
  insert into public.tavla_brus_stemme (kode, nr, deltaker, karakter) values (upper(p_kode), p_nr, meg, p_karakter)
  on conflict (kode, nr, deltaker) do update set karakter = excluded.karakter;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;

-- Verten avslører runden selv om noen ikke har stemt (f.eks. noen har gått fra bordet).
create or replace function public.tavla_brus_avslor(p_kode text, p_vert uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  update public.tavla_brus_runde set avslort = true where kode = upper(p_kode) and not avslort;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;

-- Verten tar en deltaker ut av (eller tilbake i) avstemningen. Tidligere karakterer beholdes.
create or replace function public.tavla_brus_sett_aktiv(p_kode text, p_vert uuid, p_id bigint, p_aktiv boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  update public.tavla_brus_deltaker set aktiv = p_aktiv and med where kode = upper(p_kode) and id = p_id;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.tavla_brus_opprett(text, text, text) to anon, authenticated;
grant execute on function public.tavla_brus_bli_med(text, text, boolean) to anon, authenticated;
grant execute on function public.tavla_brus_hent(text, integer, uuid) to anon, authenticated;
grant execute on function public.tavla_brus_vert(text, uuid) to anon, authenticated;
grant execute on function public.tavla_brus_ny_runde(text, uuid, text) to anon, authenticated;
grant execute on function public.tavla_brus_stem(text, uuid, integer, integer) to anon, authenticated;
grant execute on function public.tavla_brus_avslor(text, uuid) to anon, authenticated;
grant execute on function public.tavla_brus_sett_aktiv(text, uuid, bigint, boolean) to anon, authenticated;

-- Verten tar en deltaker bort fra testen (p_med = false) eller med igjen (true), f.eks. før en del 2.
-- Bortetatte stemmer ikke, og karakterene deres telles ikke med i snitt, statistikk eller arkiv.
-- Virker også når testen er avsluttet, så verten kan velge hvem som er med før del 2 åpnes.
create or replace function public.tavla_brus_sett_med(p_kode text, p_vert uuid, p_id bigint, p_med boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  update public.tavla_brus_deltaker set med = p_med, aktiv = p_med where kode = upper(p_kode) and id = p_id;
  perform public.tavla_juletest_arkiver(upper(p_kode)); -- avsluttet test: arkivet følger med
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.tavla_brus_sett_med(text, uuid, bigint, boolean) to anon, authenticated;

-- Verten legger til en deltaker uten telefon (verten stemmer for vedkommende).
create or replace function public.tavla_brus_vert_legg_til(p_kode text, p_vert uuid, p_navn text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 20);
  d public.tavla_brus_deltaker%rowtype;
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  if exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and avsluttet is not null) then
    return jsonb_build_object('ok', false, 'feil', 'avsluttet');
  end if;
  if (select count(*) from public.tavla_brus_deltaker where kode = upper(p_kode)) >= 40 then
    return jsonb_build_object('ok', false, 'feil', 'fullt');
  end if;
  select * into d from public.tavla_brus_deltaker where kode = upper(p_kode) and lower(navn) = lower(v_navn);
  if found then
    if d.med then
      return jsonb_build_object('ok', false, 'feil', 'navn_tatt');
    end if;
    -- Var tatt bort: tas med igjen (som før, med eller uten telefon).
    update public.tavla_brus_deltaker set med = true, aktiv = true where id = d.id;
    perform public.tavla_brus_sjekk(upper(p_kode));
    return jsonb_build_object('ok', true, 'id', d.id);
  end if;
  insert into public.tavla_brus_deltaker (kode, navn, telefon) values (upper(p_kode), v_navn, false) returning * into d;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true, 'id', d.id);
end;
$$;

-- Verten setter, retter eller fjerner (p_karakter null) en karakter for hvem som helst, i hvilken som helst runde.
create or replace function public.tavla_brus_vert_stem(p_kode text, p_vert uuid, p_id bigint, p_nr integer, p_karakter integer)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  if not exists (select 1 from public.tavla_brus_deltaker where kode = upper(p_kode) and id = p_id)
     or not exists (select 1 from public.tavla_brus_runde where kode = upper(p_kode) and nr = p_nr) then
    return jsonb_build_object('ok', false, 'feil', 'ukjent');
  end if;
  if p_karakter is null then
    delete from public.tavla_brus_stemme where kode = upper(p_kode) and nr = p_nr and deltaker = p_id;
  elsif p_karakter between 1 and 10 then
    insert into public.tavla_brus_stemme (kode, nr, deltaker, karakter) values (upper(p_kode), p_nr, p_id, p_karakter)
    on conflict (kode, nr, deltaker) do update set karakter = excluded.karakter;
  else
    return jsonb_build_object('ok', false, 'feil', 'karakter');
  end if;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.tavla_brus_vert_legg_til(text, uuid, text) to anon, authenticated;
grant execute on function public.tavla_brus_vert_stem(text, uuid, bigint, integer, integer) to anon, authenticated;

-- Verten avslutter testen (p_avslutt = true) eller åpner den igjen (false).
-- Ved avslutning avsløres en brus som eventuelt pågår, så ingenting forblir hemmelig i sluttresultatet.
-- Verten kan fortsatt rette karakterer etterpå (tavla_brus_vert_stem).
-- ---------------- Arkiv til statistikken ----------------
-- Når en test avsluttes, lagres en anonym oppsummering: hvilke drikker, hvor mange karakterer og summen.
-- Ingen deltakernavn. Arkivet slettes ikke etter 90 dager, så hjemmesiden kan vise statistikk over tid.
-- Åpnes testen igjen, fjernes oppsummeringen til den avsluttes på nytt.
create table if not exists public.tavla_juletest_arkiv_test (
  kode text primary key,
  type text not null references public.tavla_juletest_type (type),
  avsluttet timestamptz not null,
  deltakere integer not null,
  runder integer not null
);
create table if not exists public.tavla_juletest_arkiv_drikk (
  kode text not null references public.tavla_juletest_arkiv_test (kode) on delete cascade,
  nr integer not null,
  navn text not null,
  antall integer not null,
  sum integer not null,
  primary key (kode, nr)
);
alter table public.tavla_juletest_arkiv_test enable row level security;
alter table public.tavla_juletest_arkiv_drikk enable row level security;
revoke all on public.tavla_juletest_arkiv_test, public.tavla_juletest_arkiv_drikk from anon, authenticated;

create or replace function public.tavla_juletest_arkiver(p_kode text)
returns void language plpgsql security definer set search_path = public as $$
declare
  t public.tavla_brus_test%rowtype;
begin
  select * into t from public.tavla_brus_test where kode = p_kode and avsluttet is not null;
  if not found then
    return;
  end if;
  delete from public.tavla_juletest_arkiv_test where kode = t.kode;
  insert into public.tavla_juletest_arkiv_test (kode, type, avsluttet, deltakere, runder)
  values (t.kode, t.type, t.avsluttet,
          (select count(distinct s.deltaker) from public.tavla_brus_stemme s
             join public.tavla_brus_deltaker d on d.id = s.deltaker and d.med where s.kode = t.kode),
          (select count(*) from public.tavla_brus_runde r where r.kode = t.kode));
  insert into public.tavla_juletest_arkiv_drikk (kode, nr, navn, antall, sum)
  select r.kode, r.nr, r.navn, count(s.karakter), sum(s.karakter)
    from public.tavla_brus_runde r
    join public.tavla_brus_stemme s on s.kode = r.kode and s.nr = r.nr
    join public.tavla_brus_deltaker d on d.id = s.deltaker and d.med
   where r.kode = t.kode
   group by r.kode, r.nr, r.navn;
end;
$$;
revoke all on function public.tavla_juletest_arkiver(text) from public, anon, authenticated;

create or replace function public.tavla_brus_avslutt(p_kode text, p_vert uuid, p_avslutt boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  if p_avslutt then
    update public.tavla_brus_runde set avslort = true where kode = upper(p_kode) and not avslort;
    update public.tavla_brus_test set avsluttet = coalesce(avsluttet, now()) where kode = upper(p_kode);
    perform public.tavla_juletest_arkiver(upper(p_kode));
  else
    update public.tavla_brus_test set avsluttet = null where kode = upper(p_kode);
    delete from public.tavla_juletest_arkiv_test where kode = upper(p_kode);
  end if;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.tavla_brus_avslutt(text, uuid, boolean) to anon, authenticated;

-- Åpne en tidligere test (del 2), også fra en annen telefon: med koden og verts-passordet til testen blir man vert.
-- Finnes navnet fra før, fortsetter man som den deltakeren; ellers legges man til. Testen forblir avsluttet
-- til verten trykker «Åpne testen igjen».
create or replace function public.tavla_brus_ta_over(p_kode text, p_navn text, p_passord text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 20);
  t public.tavla_brus_test%rowtype;
  d public.tavla_brus_deltaker%rowtype;
begin
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  select * into t from public.tavla_brus_test where kode = upper(p_kode) for update;
  if not found or t.eier_passord is null or t.eier_passord <> crypt(coalesce(p_passord, ''), t.eier_passord) then
    perform pg_sleep(1); -- gjør gjetting tregt
    return jsonb_build_object('ok', false, 'feil', 'passord');
  end if;
  select * into d from public.tavla_brus_deltaker where kode = t.kode and lower(navn) = lower(v_navn);
  if found then
    update public.tavla_brus_deltaker set aktiv = true, med = true, telefon = true where id = d.id;
  else
    if (select count(*) from public.tavla_brus_deltaker where kode = t.kode) >= 40 then
      return jsonb_build_object('ok', false, 'feil', 'fullt');
    end if;
    insert into public.tavla_brus_deltaker (kode, navn) values (t.kode, v_navn) returning * into d;
  end if;
  perform public.tavla_brus_sjekk(t.kode);
  return jsonb_build_object('ok', true, 'kode', t.kode, 'vert', t.vert, 'id', d.id, 'token', d.token, 'navn', d.navn);
end;
$$;
grant execute on function public.tavla_brus_ta_over(text, text, text) to anon, authenticated;

-- ---------------- Bruslista og logobilder ----------------
-- Verten kan skrive inn alle brusene før testen (og ta bilde av logoen). Så velger verten bare hvilken som
-- serveres. Lista og bildene er hemmelige: bare verten ser dem, og andre får bildet til en brus først når
-- runden er avslørt (bildet vises som bakgrunn ved avsløringen og som miniatyr i listene).
-- En runde hører til en sort via navnet (uten hensyn til store og små bokstaver).
create table if not exists public.tavla_brus_sort (
  id bigint generated always as identity primary key,
  kode text not null references public.tavla_brus_test (kode) on delete cascade,
  navn text not null check (char_length(navn) between 1 and 40),
  bilde text check (bilde is null or (bilde like 'data:image/%' and char_length(bilde) <= 400000)),
  oppdatert timestamptz not null default now()
);
create unique index if not exists tavla_brus_sort_navn on public.tavla_brus_sort (kode, lower(navn));
alter table public.tavla_brus_sort enable row level security;
revoke all on public.tavla_brus_sort from anon, authenticated;

-- Verten: hele bruslista med bilder og hvor mange ganger hver er servert.
create or replace function public.tavla_brus_sorter(p_kode text, p_vert uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert) then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  return jsonb_build_object('ok', true, 'sorter', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', b.id, 'navn', b.navn, 'bilde', b.bilde,
             'servert', (select coalesce(jsonb_agg(r.nr order by r.nr), '[]'::jsonb) from public.tavla_brus_runde r
                          where r.kode = b.kode and lower(r.navn) = lower(b.navn)))
           order by b.id)
      from public.tavla_brus_sort b where b.kode = upper(p_kode)), '[]'::jsonb));
end;
$$;

-- Verten: legg til eller endre en sort. p_id null = ny. p_bilde: nytt bilde (data-URL), p_fjern_bilde: fjern bildet.
-- Bytter verten navn, følger runder med det gamle navnet med.
create or replace function public.tavla_brus_lagre_sort(p_kode text, p_vert uuid, p_id bigint, p_navn text, p_bilde text default null, p_fjern_bilde boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_navn text := public.tavla_brus_rens(p_navn, 40);
  gammel public.tavla_brus_sort%rowtype;
  ny_id bigint;
begin
  perform 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert for update;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  if v_navn is null then
    return jsonb_build_object('ok', false, 'feil', 'navn');
  end if;
  if p_bilde is not null and (p_bilde not like 'data:image/%' or char_length(p_bilde) > 400000) then
    return jsonb_build_object('ok', false, 'feil', 'bilde');
  end if;
  if exists (select 1 from public.tavla_brus_sort where kode = upper(p_kode) and lower(navn) = lower(v_navn)
              and id is distinct from p_id) then
    return jsonb_build_object('ok', false, 'feil', 'brus_finnes');
  end if;
  if p_id is null then
    if (select count(*) from public.tavla_brus_sort where kode = upper(p_kode)) >= 60 then
      return jsonb_build_object('ok', false, 'feil', 'fullt');
    end if;
    insert into public.tavla_brus_sort (kode, navn, bilde) values (upper(p_kode), v_navn, p_bilde) returning id into ny_id;
  else
    select * into gammel from public.tavla_brus_sort where id = p_id and kode = upper(p_kode);
    if not found then
      return jsonb_build_object('ok', false, 'feil', 'ukjent');
    end if;
    update public.tavla_brus_sort
       set navn = v_navn,
           bilde = case when p_fjern_bilde then null else coalesce(p_bilde, bilde) end,
           oppdatert = now()
     where id = p_id;
    if lower(gammel.navn) <> lower(v_navn) or gammel.navn <> v_navn then
      update public.tavla_brus_runde set navn = v_navn where kode = upper(p_kode) and lower(navn) = lower(gammel.navn);
    end if;
    ny_id := p_id;
  end if;
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true, 'id', ny_id);
end;
$$;

create or replace function public.tavla_brus_slett_sort(p_kode text, p_vert uuid, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.tavla_brus_test where kode = upper(p_kode) and vert = p_vert) then
    return jsonb_build_object('ok', false, 'feil', 'ikke_vert');
  end if;
  delete from public.tavla_brus_sort where id = p_id and kode = upper(p_kode);
  perform public.tavla_brus_sjekk(upper(p_kode));
  return jsonb_build_object('ok', true);
end;
$$;

-- Bildet til en runde: for alle når runden er avslørt, ellers bare for verten.
create or replace function public.tavla_brus_bilde(p_kode text, p_nr integer, p_vert uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r public.tavla_brus_runde%rowtype;
  v_bilde text;
begin
  select * into r from public.tavla_brus_runde where kode = upper(p_kode) and nr = p_nr;
  if not found then
    return jsonb_build_object('ok', false, 'feil', 'ukjent');
  end if;
  if not exists (select 1 from public.tavla_brus_test where kode = r.kode and (avsluttet is not null or vert = p_vert)) then
    return jsonb_build_object('ok', false, 'feil', 'skjult');
  end if;
  select bilde into v_bilde from public.tavla_brus_sort where kode = r.kode and lower(navn) = lower(r.navn);
  return jsonb_build_object('ok', true, 'bilde', v_bilde);
end;
$$;

grant execute on function public.tavla_brus_sorter(text, uuid) to anon, authenticated;
grant execute on function public.tavla_brus_lagre_sort(text, uuid, bigint, text, text, boolean) to anon, authenticated;
grant execute on function public.tavla_brus_slett_sort(text, uuid, bigint) to anon, authenticated;
grant execute on function public.tavla_brus_bilde(text, integer, uuid) to anon, authenticated;

-- ---------------- Tidligere tester (med passordet, uten kode) ----------------
-- Verten skriver navnet og passordet sitt og får en liste over sine egne tester (de siste 90 dagene),
-- med verten, antall deltakere og brus og vinneren. Fra lista kan verten se resultatet
-- (tavlevisningen, bare lesing) eller åpne testen igjen som vert med tavla_brus_ta_over.
-- Koder vises bare til den som kan passordet; ingen nøkler returneres.
drop function if exists public.tavla_brus_tidligere(text);
drop function if exists public.tavla_brus_tidligere(text, text);
create or replace function public.tavla_brus_tidligere(p_navn text, p_passord text, p_type text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_eier text := lower(public.tavla_brus_rens(p_navn, 20));
begin
  if not exists (select 1 from public.tavla_brus_test t
                  where t.eier = v_eier and t.eier_passord = crypt(coalesce(p_passord, ''), t.eier_passord)
                    and t.oppdatert > now() - interval '90 days') then
    perform pg_sleep(1);
    return jsonb_build_object('ok', false, 'feil', 'ingen_tester');
  end if;
  return jsonb_build_object('ok', true, 'tester', coalesce((
    select jsonb_agg(x order by x->>'oppdatert' desc)
    from (
      select jsonb_build_object(
        'kode', t.kode,
        'type', t.type,
        'opprettet', t.opprettet,
        'oppdatert', t.oppdatert,
        'avsluttet', t.avsluttet is not null,
        'vert', (select d.navn from public.tavla_brus_deltaker d where d.kode = t.kode order by d.id limit 1),
        'deltakere', (select count(*) from public.tavla_brus_deltaker d where d.kode = t.kode and d.med),
        'runder', (select count(*) from public.tavla_brus_runde r where r.kode = t.kode),
        'vinner', (
          select jsonb_build_object('navn', r.navn, 'snitt', round(avg(s.karakter)::numeric, 1))
          from public.tavla_brus_runde r
          join public.tavla_brus_stemme s on s.kode = r.kode and s.nr = r.nr
          join public.tavla_brus_deltaker dm on dm.id = s.deltaker and dm.med
          where r.kode = t.kode and r.avslort
          group by r.nr, r.navn
          order by avg(s.karakter) desc, r.nr
          limit 1
        )
      ) as x
      from public.tavla_brus_test t
      where t.oppdatert > now() - interval '90 days'
        and t.eier = v_eier and t.eier_passord = crypt(coalesce(p_passord, ''), t.eier_passord)
        and (p_type is null or t.type = p_type)
      order by t.oppdatert desc
      limit 50
    ) liste
  ), '[]'::jsonb));
end;
$$;
revoke all on function public.tavla_brus_tidligere(text, text, text) from public;
grant execute on function public.tavla_brus_tidligere(text, text, text) to anon, authenticated;


-- ---------------- Statistikk (hjemmesiden og hver test) ----------------
-- p_type null: alle testene samlet, med en oppdeling per type. Ellers bare den typen.
-- Bygger på arkivet (bare avsluttede tester), uten navn på deltakere. Topplista slår sammen drikker med
-- samme navn (uten hensyn til store og små bokstaver) og krever minst 3 karakterer.
create or replace function public.tavla_juletest_statistikk(p_type text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if p_type is not null and not exists (select 1 from public.tavla_juletest_type where type = p_type) then
    return jsonb_build_object('ok', false, 'feil', 'type');
  end if;
  return jsonb_build_object(
    'ok', true,
    'type', p_type,
    'tester', (select count(*) from public.tavla_juletest_arkiv_test where p_type is null or type = p_type),
    'deltakere', (select coalesce(sum(deltakere), 0) from public.tavla_juletest_arkiv_test where p_type is null or type = p_type),
    'smakt', (select count(*) from public.tavla_juletest_arkiv_drikk d join public.tavla_juletest_arkiv_test a using (kode)
               where p_type is null or a.type = p_type),
    'karakterer', (select coalesce(sum(d.antall), 0) from public.tavla_juletest_arkiv_drikk d join public.tavla_juletest_arkiv_test a using (kode)
                    where p_type is null or a.type = p_type),
    'snitt', (select round(sum(d.sum)::numeric / nullif(sum(d.antall), 0), 2) from public.tavla_juletest_arkiv_drikk d
               join public.tavla_juletest_arkiv_test a using (kode) where p_type is null or a.type = p_type),
    'topp', coalesce((
      select jsonb_agg(x order by (x->>'snitt')::numeric desc, (x->>'antall')::integer desc)
      from (
        select jsonb_build_object(
                 'navn', min(d.navn),
                 'type', a.type,
                 'snitt', round(sum(d.sum)::numeric / sum(d.antall), 2),
                 'antall', sum(d.antall),
                 'tester', count(distinct d.kode)) as x
          from public.tavla_juletest_arkiv_drikk d join public.tavla_juletest_arkiv_test a using (kode)
         where p_type is null or a.type = p_type
         group by a.type, lower(btrim(d.navn))
        having sum(d.antall) >= 3
         order by sum(d.sum)::numeric / sum(d.antall) desc, sum(d.antall) desc
         limit 10
      ) liste), '[]'::jsonb),
    'typer', case when p_type is null then coalesce((
      select jsonb_agg(jsonb_build_object(
               'type', ty.type,
               'navn', ty.navn,
               'tester', (select count(*) from public.tavla_juletest_arkiv_test a where a.type = ty.type),
               'karakterer', (select coalesce(sum(d.antall), 0) from public.tavla_juletest_arkiv_drikk d
                               join public.tavla_juletest_arkiv_test a using (kode) where a.type = ty.type)
             ) order by ty.type)
        from public.tavla_juletest_type ty), '[]'::jsonb) end
  );
end;
$$;
revoke all on function public.tavla_juletest_statistikk(text) from public;
grant execute on function public.tavla_juletest_statistikk(text) to anon, authenticated;

-- Tester som var avsluttet før arkivet fantes, tas med én gang.
do $$
declare k text;
begin
  for k in select kode from public.tavla_brus_test t where avsluttet is not null
             and not exists (select 1 from public.tavla_juletest_arkiv_test a where a.kode = t.kode) loop
    perform public.tavla_juletest_arkiver(k);
  end loop;
end;
$$;

-- Tester fra før verten valgte eget passord: eieren blir verten (første deltaker), passordet det gamle startpassordet.
update public.tavla_brus_test t
   set eier = lower((select d.navn from public.tavla_brus_deltaker d where d.kode = t.kode order by d.id limit 1)),
       eier_passord = (select verdi from public.tavla_brus_innstilling where nokkel = 'startpassord')
 where t.eier_passord is null;
