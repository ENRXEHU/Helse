#!/usr/bin/env bash
# Bygger nettappen og kopierer til docs/ (GitHub Pages). Kjør fra repo-roten.
set -euo pipefail
(cd app && npx expo export -p web >/dev/null)
python3 - <<'PY'
p = 'app/dist/index.html'
s = open(p).read()
csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://awjrrkslioqzsnnfkyqi.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'"
ins = (f'<meta http-equiv="Content-Security-Policy" content="{csp}">'
       '<meta name="referrer" content="no-referrer">'
       '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
       '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Helse">'
       '<style>html,body{height:100%;overflow:hidden;background:#0E1116}#root{position:fixed;top:0;left:0;right:0;bottom:0;height:auto}</style></head>')
open(p, 'w').write(s.replace('</head>', ins, 1))
PY
rm -rf docs/* && cp -r app/dist/. docs/ && touch docs/.nojekyll
