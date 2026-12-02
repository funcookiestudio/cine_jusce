#!/bin/bash
# Roda a bateria completa contra a pasta do app em $1 (padrão: raiz do projeto). Saída: /tmp/suite_$2/
# Uso: run_suite.sh <pasta> <rótulo> [contratos.json]   (cria sempre um servidor novo; mata os anteriores)
APP=${1:-/home/claude/cine_jusce}; TAG=${2:-run}; OUT=/tmp/suite_$TAG; mkdir -p $OUT
ROOT=/home/claude/cine_jusce; T=$ROOT/ENGINEERING/TESTS; WR=/tmp/wr/node_modules/.bin/wrangler
filt(){ grep -v "agent-proxy\|sparrow\|workers.cloudflare\|Allowed\|Use the Read"; }
pkill -f wrangler; pkill -f workerd; sleep 2; rm -rf /tmp/wstate
(cd $APP && setsid nohup $WR dev --local --port 8787 --persist-to /tmp/wstate --var TMDB_BASE:http://127.0.0.1:9911 > $OUT/wrangler.log 2>&1 < /dev/null &)
for i in $(seq 90); do curl -s -m 3 -H "Origin: http://localhost:8787" localhost:8787/api/config >/dev/null && break; sleep 1; done
B=http://localhost:8787
cd $ROOT
echo "== check.sh"; bash ENGINEERING/TOOLS/check.sh 2>&1 | tail -3 | tee $OUT/check.txt
echo "== room_static_check"; node ENGINEERING/TOOLS/room_static_check.js 2>&1 | tail -4 | tee $OUT/static.txt
echo "== room_contracts"; python3 $T/baseline/room_contracts.py $B --compare $T/baseline/room_contracts_baseline.json 2>&1 | filt | tail -12 | tee $OUT/contracts.txt
echo "== api_baseline"; CINE_BASE=$B python3 $T/baseline/api_baseline.py 2>&1 | filt | tail -3 | tee $OUT/api.txt
echo "== api_smoke"; CINE_BASE=$B python3 $T/api_smoke.py 2>&1 | filt | tail -3 | tee $OUT/smoke.txt
echo "== S10 push_revocation"; CINE_LOG=$OUT/wrangler.log python3 $T/push_revocation.py 2>&1 | filt | tail -3 | tee $OUT/s10.txt
echo "== b11"; python3 $T/baseline/b11_manage.py 2>&1 | filt | tail -3 | tee $OUT/b11.txt
echo "== e2e"; CINE_BASE=$B timeout 400 python3 $T/baseline/e2e_baseline.py 2>&1 | filt > $OUT/e2e.txt; python3 - <<PY | tee $OUT/e2e_sum.txt
import json,collections
r=json.load(open('$T/baseline/results_e2e.json')); print(dict(collections.Counter(x['status'] for x in r)))
json.dump(r,open('$OUT/results_e2e.json','w'))
PY
echo "== catalog_suite"; timeout 240 python3 $T/baseline/catalog_suite.py $B $OUT/catalog.json 2>&1 | filt > $OUT/catalog.txt; tail -4 $OUT/catalog.txt
pkill -f wrangler; pkill -f workerd
