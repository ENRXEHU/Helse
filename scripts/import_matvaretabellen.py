#!/usr/bin/env python3
"""Laster ned Matvaretabellen og skriver SQL-filer (chunks) for tabellen foods_no.
Bruk: python3 scripts/import_matvaretabellen.py OUTDIR   – kjør så filene i SQL Editor, eller via Management API."""
import json, sys, urllib.request, os
out = sys.argv[1] if len(sys.argv) > 1 else "."
os.makedirs(out, exist_ok=True)
data = json.load(urllib.request.urlopen("https://www.matvaretabellen.no/api/nb/foods.json"))["foods"]
rows = []
for f in data:
    c = {x["nutrientId"]: x.get("quantity") for x in f["constituents"]}
    rows.append({
        "id": f["foodId"], "name": f["foodName"], "kcal": (f.get("calories") or {}).get("quantity") or 0,
        "protein": c.get("Protein"), "carbs": c.get("Karbo"), "fat": c.get("Fett"), "fiber": c.get("Fiber"),
        "portions": [{"name": p["portionName"], "unit": p["portionUnit"], "grams": p["quantity"]} for p in f.get("portions", []) if p.get("unit") == "g"],
    })
for i in range(0, len(rows), 400):
    chunk = json.dumps(rows[i:i + 400], ensure_ascii=False).replace("$", "\\u0024")
    sql = ("insert into public.foods_no (id,name,kcal,protein,carbs,fat,fiber,portions) "
           "select id,name,kcal,protein,carbs,fat,fiber,coalesce(portions,'[]'::jsonb) from jsonb_to_recordset($j$" + chunk + "$j$::jsonb) "
           "as t(id text,name text,kcal real,protein real,carbs real,fat real,fiber real,portions jsonb) "
           "on conflict (id) do update set name=excluded.name,kcal=excluded.kcal,protein=excluded.protein,carbs=excluded.carbs,fat=excluded.fat,fiber=excluded.fiber,portions=excluded.portions;")
    open(f"{out}/foods_{i // 400:02d}.sql", "w").write(sql)
print(len(rows), "matvarer")
