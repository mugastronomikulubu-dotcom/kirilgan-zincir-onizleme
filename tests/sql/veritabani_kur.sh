#!/bin/bash
# Yerel, izole test veritabanı kurar: Supabase iskeleti + supabase/00N_*.sql migration'ları.
# YALNIZCA yerel PostgreSQL içindir; canlı veritabanında çalıştırmayın.
# kullanım: tests/sql/veritabani_kur.sh <veritabanı adı> [son migration numarası, varsayılan 7]
# Bağlantı: PGHOST, PGPORT, PGUSER ortam değişkenleri (varsayılan /tmp, 5433, postgres)
set -e
DB=${1:?veritabanı adı gerekli}; LAST=${2:-7}
cd "$(dirname "$0")/../.."
export PGOPTIONS='-c client_min_messages=warning'
export PGHOST=${PGHOST:-/tmp} PGPORT=${PGPORT:-5433} PGUSER=${PGUSER:-postgres}
P="psql -v ON_ERROR_STOP=1 -q"
case "$PGHOST" in localhost|127.0.0.1|/tmp|/var/run/postgresql) ;; *) echo "Güvenlik: yalnızca yerel PostgreSQL'e izin verilir (PGHOST=$PGHOST)"; exit 1;; esac
$P -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
$P -d "$DB" -f tests/sql/supabase_stub.sql >/dev/null 2>&1
for f in supabase/00[1-$LAST]_*.sql; do $P -d "$DB" -f "$f" >/dev/null; echo "uygulandı: $(basename "$f")"; done
