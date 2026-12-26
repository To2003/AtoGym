#!/bin/sh
# Carga un respaldo en una base con las migraciones aplicadas y SIN gente. Si algo falla, no deja nada a medias.
# Necesita DB_URL y CLAVE_RESPALDO. Uso: scripts/restaurar.sh archivo.sql.gz.gpg
set -eu
: "${DB_URL:?Falta DB_URL}" "${CLAVE_RESPALDO:?Falta CLAVE_RESPALDO}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
[ "$(psql "$DB_URL" -Atc 'select count(*) from auth.users')" = 0 ] || { echo 'Esa base ya tiene cuentas: no se toca.' >&2; exit 1; }
printf %s "$CLAVE_RESPALDO" | gpg --homedir "$tmp" --batch --pinentry-mode loopback --passphrase-fd 0 -o "$tmp/datos.sql.gz" --decrypt "$1"
gunzip "$tmp/datos.sql.gz"
# "replica" apaga los disparadores: si no, cada cuenta crearía otro perfil.
psql "$DB_URL" -q --single-transaction -v ON_ERROR_STOP=1 \
  -c 'set session_replication_role = replica' -c 'delete from public.configuracion' -f "$tmp/datos.sql" >/dev/null
echo 'Listo. Personas:' "$(psql "$DB_URL" -Atc 'select count(*) from public.perfiles')"
