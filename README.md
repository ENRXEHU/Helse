# Helse – trinn 1: Garmin-data i appen

```
Garmin Personal API ──► Supabase Edge Function (garmin-sync, hver time) ──► Postgres ──► Expo-app (iPhone)
```

Mapper:
- `supabase/migrations/0001_init.sql` – tabeller og tilgangsregler (RLS)
- `supabase/functions/garmin-sync/` – henter data fra Garmin og lagrer dem
- `app/` – iPhone-appen (Expo / React Native): I dag, Trender, Aktiviteter

## 1. Supabase-prosjekt
1. Lag konto på supabase.com og et nytt prosjekt. Velg en EU-region.
2. **SQL Editor → New query:** lim inn innholdet i `supabase/migrations/0001_init.sql` og trykk Run.
3. **Authentication → Providers → Email:** skru av «Confirm email» (enklest for eget bruk).
4. **Authentication → Users → Add user:** lag din bruker (e-post + passord). Kopier **User UID**.
5. **Project Settings → API:** noter *Project URL* og *anon public key*. (Ikke bruk `service_role` i appen.)

## 2. Synk-funksjonen
Krever Supabase CLI (`npm i -g supabase` eller `brew install supabase/tap/supabase`). Kjør på din egen maskin:

```bash
supabase login
supabase link --project-ref <prosjekt-ref>        # står i URL-en: https://<prosjekt-ref>.supabase.co

# Hemmeligheter. Skriv dem selv i terminalen. Ikke send dem til noen eller lagre dem i filer.
supabase secrets set GARMIN_API_KEY='<Garmin Personal API-nøkkelen>'
supabase secrets set SYNC_SECRET='<lang tilfeldig streng, f.eks. fra `openssl rand -hex 32`>'
supabase secrets set OWNER_USER_ID='<User UID fra steg 1.4>'

supabase functions deploy garmin-sync --no-verify-jwt
```

Første kjøring (henter 90 dagers historikk):

```bash
curl -X POST 'https://<prosjekt-ref>.supabase.co/functions/v1/garmin-sync?days=90' \
  -H 'x-sync-secret: <SYNC_SECRET>'
```
Svaret skal være `{"ok":true,...}`. Ved feil står årsaken i svaret og i tabellen `sync_log` (vises også i appen).

### Automatisk hver time
SQL Editor (bytt ut `<prosjekt-ref>` og `<SYNC_SECRET>`):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('garmin-sync-hourly', '7 * * * *', $$
  select net.http_post(
    url := 'https://<prosjekt-ref>.supabase.co/functions/v1/garmin-sync?days=3',
    headers := '{"x-sync-secret": "<SYNC_SECRET>"}'::jsonb
  );
$$);
```

### Nøkkelen utløper
Garmin-nøkkelen har utløpsdato (30 dager – 1 år) og du får e-post en uke før. Lag da en ny i Garmin Connect og kjør `supabase secrets set GARMIN_API_KEY=...` på nytt. Appen viser «Synk feilet» hvis nøkkelen slutter å virke.

## 3. Appen
```bash
cd app
cp .env.example .env     # fyll inn Project URL og anon key
npm install
npx expo start
```
Installer **Expo Go** på iPhonen, skann QR-koden, og logg inn med brukeren fra steg 1.4.
(Permanent installasjon uten Expo Go krever Apple-utviklerkonto og Mac – tas senere.)

## Kjente forbehold
- Feltnavnene er hentet fra Garmins offisielle spesifikasjon og ett test-svar, men jeg har ikke sett selve verdiene. Hvis et kort i appen viser «–», sjekk kolonnen `raw` i databasen og si fra, så justerer vi uttrekket.
- Training Readiness / Training Load finnes ikke i API-et. Egne mål regnes ut i neste trinn.
- Garmin har rate limits. Ved 429 prøver neste planlagte kjøring på nytt.
