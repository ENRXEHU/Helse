// Bildeanalyse av mat med Claude. Krever innlogget bruker (verify_jwt) og hemmeligheten ANTHROPIC_API_KEY.
// POST { image_base64: string, media_type: "image/jpeg"|..., hint?: string }
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, json } from "../_shared/cors.ts";

const MODEL = Deno.env.get("ANALYZE_MODEL") ?? "claude-sonnet-5-5";
const DAILY_LIMIT = Number(Deno.env.get("AI_DAILY_LIMIT") ?? 40);
const MAX_B64 = 6_000_000; // ca. 4,5 MB bilde

const TOOL = {
  name: "report_meal",
  description: "Rapporter hva som er på bildet og estimert næringsinnhold per matvare.",
  input_schema: {
    type: "object",
    properties: {
      is_food: { type: "boolean", description: "false hvis bildet ikke viser mat eller drikke" },
      meal_description: { type: "string", description: "Kort beskrivelse av måltidet på norsk" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Norsk navn, f.eks. 'Speilegg' eller 'Kokt potet'" },
            estimated_grams: { type: "number" },
            kcal: { type: "number" },
            protein_g: { type: "number" },
            carbs_g: { type: "number" },
            fat_g: { type: "number" },
            fiber_g: { type: "number" },
            confidence: { type: "string", enum: ["høy", "middels", "lav"] },
          },
          required: ["name", "estimated_grams", "kcal", "protein_g", "carbs_g", "fat_g", "confidence"],
        },
      },
      notes: { type: "string", description: "Usikkerhet, skjulte ingredienser (olje, smør, saus) og tips til å justere" },
    },
    required: ["is_food", "meal_description", "items", "notes"],
  },
};

const SYSTEM = `Du er en erfaren klinisk ernæringsfysiolog som estimerer kalorier og makronæringsstoffer fra matbilder.
- Del måltidet i separate matvarer, og estimer vekt i gram (spiselig del) ut fra tallerken-, bestikk- og emballasjestørrelse.
- Tenk på vanlige norske matvarer og porsjoner. Ta med synlig fett, saus, dressing og drikke.
- Verdiene må henge sammen: kcal ≈ 4×protein + 4×karbohydrat + 9×fett (innen ca. 10 %).
- Vær ærlig om usikkerhet: sett lav tillit når porsjon eller innhold er uklart, og nevn skjulte kalorier (stekefett, smør, olje) i notes.
- Hvis brukeren har gitt en beskrivelse, bruk den som fasit for hva maten er.
- Hvis bildet ikke viser mat eller drikke, sett is_food=false og items=[].
Svar kun via verktøyet report_meal.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return json({ error: "no_api_key", message: "Bildeanalyse er ikke satt opp ennå (mangler ANTHROPIC_API_KEY i Supabase)." }, 501);

    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ error: "unauthorized", message: "Ikke innlogget" }, 401);

    const body = await req.json();
    const b64 = String(body.image_base64 ?? "");
    const mediaType = String(body.media_type ?? "image/jpeg");
    if (!b64 || b64.length > MAX_B64) return json({ error: "bad_image", message: "Bildet mangler eller er for stort" }, 400);
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mediaType)) return json({ error: "bad_image", message: "Ugyldig bildeformat" }, 400);
    const hint = String(body.hint ?? "").slice(0, 300);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: used } = await admin.rpc("bump_ai_usage", { p_user: u.user.id, p_limit: DAILY_LIMIT });
    if (used === -1) return json({ error: "limit", message: `Daglig grense på ${DAILY_LIMIT} bildeanalyser er nådd.` }, 429);

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: "report_meal" },
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
            { type: "text", text: hint ? `Beskrivelse fra bruker: ${hint}\nEstimer måltidet.` : "Estimer måltidet på bildet." },
          ],
        }],
      }),
      signal: AbortSignal.timeout(50000),
    });
    const out = await r.json();
    if (!r.ok) return json({ error: "anthropic", message: out?.error?.message ?? `Claude API svarte ${r.status}` }, 502);
    // deno-lint-ignore no-explicit-any
    const tool = (out.content ?? []).find((c: any) => c.type === "tool_use");
    if (!tool) return json({ error: "no_result", message: "Fikk ikke noe resultat fra analysen" }, 502);
    return json({ result: tool.input });
  } catch (e) {
    return json({ error: "server", message: e instanceof Error ? e.message : String(e) }, 500);
  }
});
