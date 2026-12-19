// Søk i norsk matvaretabell (egen tabell foods_no) og Open Food Facts (navn eller strekkode).
// POST { q?: string, barcode?: string }  ->  { results: FoodResult[] }
// Krever innlogget bruker (verify_jwt).
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, json } from "../_shared/cors.ts";

// deno-lint-ignore no-explicit-any
type J = any;
type Per100 = { kcal: number; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null };
type Result = {
  id: string; source: "matvaretabellen" | "openfoodfacts"; name: string; brand?: string;
  per100: Per100; portions: { name: string; grams: number }[]; serving_g?: number | null;
};

const OFF = "https://world.openfoodfacts.org";
const UA = { "User-Agent": "HelseApp/1.0 (personlig bruk)" };
const OFF_FIELDS = "code,product_name,product_name_no,brands,nutriments,serving_quantity,serving_size";
const n = (v: J): number | null => { const x = Number(v); return v === undefined || v === null || v === "" || !isFinite(x) ? null : x; };

function fromOff(p: J): Result | null {
  const m = p.nutriments ?? {};
  let kcal = n(m["energy-kcal_100g"]);
  if (kcal === null) { const kj = n(m["energy_100g"]); if (kj !== null) kcal = kj / 4.184; }
  const name = p.product_name_no || p.product_name;
  if (kcal === null || !name) return null;
  const serving = n(p.serving_quantity);
  return {
    id: String(p.code), source: "openfoodfacts", name: String(name), brand: p.brands ? String(p.brands).split(",")[0] : undefined,
    per100: { kcal: Math.round(kcal), protein: n(m["proteins_100g"]), carbs: n(m["carbohydrates_100g"]), fat: n(m["fat_100g"]), fiber: n(m["fiber_100g"]) },
    portions: serving ? [{ name: "porsjon", grams: serving }] : [], serving_g: serving,
  };
}

async function offFetch(url: string): Promise<J> {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(7000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ results: [], message: "Ikke innlogget" }, 401);
    const { q, barcode } = await req.json();
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const results: Result[] = [];

    if (barcode) {
      const code = String(barcode).replace(/\D/g, "");
      if (code.length < 6) return json({ results: [], message: "Ugyldig strekkode" });
      const d = await offFetch(`${OFF}/api/v2/product/${code}.json?fields=${OFF_FIELDS}`);
      const r = d?.status === 1 ? fromOff({ ...d.product, code }) : null;
      return json({ results: r ? [r] : [], message: r ? undefined : "Fant ikke strekkoden i Open Food Facts" });
    }

    const query = String(q ?? "").trim().slice(0, 80);
    if (query.length < 2) return json({ results: [] });
    const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 0).slice(0, 4);

    let sel = db.from("foods_no").select("id,name,kcal,protein,carbs,fat,fiber,portions").limit(60);
    for (const w of words) sel = sel.ilike("name", `%${w.replace(/[%_,()]/g, "")}%`);
    const [local, off] = await Promise.all([
      sel,
      offFetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=10&lc=no&fields=${OFF_FIELDS}`),
    ]);

    const first = words[0] ?? "";
    const rank = (name: string) => {
      const l = name.toLowerCase();
      return (l === query.toLowerCase() ? 0 : l.startsWith(first) ? 1 : 2) * 1000 + l.length;
    };
    for (const f of (local.data ?? []).sort((a: J, b: J) => rank(a.name) - rank(b.name)).slice(0, 12)) {
      results.push({
        id: f.id, source: "matvaretabellen", name: f.name,
        per100: { kcal: Math.round(f.kcal), protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber },
        portions: (f.portions ?? []).map((p: J) => ({ name: p.name, grams: p.grams })),
      });
    }
    for (const p of off?.products ?? []) { const r = fromOff(p); if (r) results.push(r); }
    return json({ results });
  } catch (e) {
    return json({ results: [], message: e instanceof Error ? e.message : String(e) }, 500);
  }
});
