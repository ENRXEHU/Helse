-- Stram inn tabelltilgang: appen bruker alltid innlogget bruker (rolle authenticated), aldri anon.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- Data fra Garmin og oppslagstabellene skrives bare av edge functions (service role). Innlogget bruker kan kun lese.
revoke insert, update, delete, truncate, references, trigger on public.garmin_daily, public.garmin_activities, public.sync_log, public.foods_no, public.ai_usage from authenticated;
-- Ingen trenger truncate/references/trigger på egne tabeller via API-et.
revoke truncate, references, trigger on public.food_log, public.training_plan, public.workout_logs, public.user_settings from authenticated;
