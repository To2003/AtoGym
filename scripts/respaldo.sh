#!/bin/sh
# Guarda los datos y las cuentas en un archivo cifrado. El esquema sale de las migraciones.
# Necesita DB_URL y CLAVE_RESPALDO. Uso: scripts/respaldo.sh archivo.sql.gz.gpg
set -eu
: "${DB_URL:?Falta DB_URL}" "${CLAVE_RESPALDO:?Falta CLAVE_RESPALDO}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# En pasos separados: con una tubería, un pg_dump cortado pasaría por bueno.
pg_dump "$DB_URL" --data-only --no-owner --no-privileges -t 'public.*' -t auth.users -t auth.identities -f "$tmp/datos.sql"
gzip "$tmp/datos.sql"
printf %s "$CLAVE_RESPALDO" | gpg --homedir "$tmp" --batch --yes --pinentry-mode loopback --passphrase-fd 0 --symmetric --cipher-algo AES256 -o "$1" "$tmp/datos.sql.gz"
