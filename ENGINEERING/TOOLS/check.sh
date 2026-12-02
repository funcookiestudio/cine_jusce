#!/usr/bin/env bash
# Verificação estática barata (sem instalar nada): sintaxe, segredos óbvios, padrões perigosos.
# Uso: bash ENGINEERING/TOOLS/check.sh   -> sai com 1 se algo falhar
cd "$(dirname "$0")/../.." || exit 1
fail=0
for f in worker.js push.js src/*.js core.js room*.js catalog*.js sw.js; do node --check "$f" || fail=1; done
# Os módulos do Worker precisam empacotar (pega erros que o node --check não vê); só roda se o esbuild do wrangler existir
ES=${ESBUILD:-/tmp/wr/node_modules/.bin/esbuild}
if [ -x "$ES" ]; then "$ES" worker.js --bundle --format=esm --outfile=/tmp/cj-bundle.js --log-level=warning && echo "bundle ok" || fail=1; else echo "(esbuild ausente: bundle não verificado)"; fi
python3 - <<'PY' || fail=1
import re,subprocess,sys
s=open('index.html').read()
for i,m in enumerate(re.finditer(r'<script(?![^>]*src)[^>]*>(.*?)</script>',s,re.S)):
    open('/tmp/_inl%d.js'%i,'w').write(m.group(1))
    if subprocess.run(['node','--check','/tmp/_inl%d.js'%i]).returncode: sys.exit(1)
PY
echo "-- segredos óbvios"
if grep -rnE "(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|api[_-]?key['\"]?\s*[:=]\s*['\"][A-Za-z0-9]{20,}|secret['\"]?\s*[:=]\s*['\"][A-Za-z0-9]{20,})" --include=*.js --include=*.html --include=*.jsonc --include=*.md . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=ENGINEERING; then fail=1; else echo ok; fi
echo "-- padrões perigosos (revisar cada um)"
grep -nE "eval\(|new Function\(|document\.write\(|insertAdjacentHTML" worker.js catalog.js room*.js index.html sw.js push.js && fail=1 || echo ok
echo "-- innerHTML (só com texto fixo do código)"
grep -nE "innerHTML|outerHTML" catalog.js room*.js index.html | grep -vE "SVG|svg|html;" || echo ok
exit $fail
