#!/usr/bin/env bash
# Pubblica su stefanovaleri.tech le pagine (sito/), il server di gioco (server/)
# e la configurazione (deploy/). Il server di gioco si riavvia solo se è
# cambiato, perché il riavvio chiude le partite in corso.
set -euo pipefail
cd "$(dirname "$0")"
VPS=${VPS:-root@2.24.148.121}
export LC_ALL=C.UTF-8
RSYNC=(rsync -rlti --chmod=D755,F644)

echo "== Pagine"
"${RSYNC[@]}" --delete sito/ "$VPS:/var/www/stefanovaleri.tech/" | grep -v '^\.' || true

echo "== Server di gioco"
cambi=$("${RSYNC[@]}" --delete --exclude node_modules --exclude test \
  server/package.json server/package-lock.json server/src "$VPS:/opt/giochi/server/" | grep -v '^\.' || true)
servizio=$("${RSYNC[@]}" deploy/giochi.service "$VPS:/etc/systemd/system/giochi.service" | grep -v '^\.' || true)
[ -n "$cambi" ] && echo "$cambi"
if [ -n "$cambi$servizio" ]; then
  echo "-> installo le dipendenze e riavvio (le partite in corso si chiudono)"
  ssh "$VPS" 'export LC_ALL=C.UTF-8; set -e; cd /opt/giochi/server
    npm ci --omit=dev --no-audit --no-fund --loglevel=error
    systemctl daemon-reload; systemctl enable --quiet giochi; systemctl restart giochi'
else
  echo "nessuna modifica: il server non si riavvia"
fi

echo "== Caddy"
caddy=$("${RSYNC[@]}" deploy/Caddyfile "$VPS:/etc/caddy/Caddyfile" | grep -v '^\.' || true)
if [ -n "$caddy" ]; then
  ssh "$VPS" 'caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1 | tail -1 && systemctl reload caddy'
else
  echo "configurazione invariata"
fi

echo "== Verifica"
sleep 2
for u in / /turni/ /impostore/ /gioco/matchmake/; do
  printf '%-20s %s\n' "$u" "$(curl -s -o /dev/null -w '%{http_code}' "https://stefanovaleri.tech$u")"
done
