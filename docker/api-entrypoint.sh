#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${ADMIN_PIN:?ADMIN_PIN is required}"
: "${GUEST_PIN:?GUEST_PIN is required}"
: "${SESSION_SECRET:?SESSION_SECRET is required}"

hash_pin() {
  PIN_TO_HASH="$1" node -e '
    const { randomBytes, scryptSync } = require("node:crypto");
    const pin = process.env.PIN_TO_HASH;
    const salt = randomBytes(16);
    const digest = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    process.stdout.write("scrypt$16384$8$1$" + salt.toString("base64url") + "$" + digest.toString("base64url"));
  '
}

export ADMIN_PIN_HASH="$(hash_pin "$ADMIN_PIN")"
export GUEST_PIN_HASH="$(hash_pin "$GUEST_PIN")"
export SESSION_TOKEN_SECRET="$SESSION_SECRET"
export ALLOWED_ORIGIN="${ALLOWED_ORIGIN:-http://localhost:8080}"
export TRUST_PROXY="${TRUST_PROXY:-true}"
export PORT="${PORT:-3000}"

if [ -n "${DATABASE_SSL_CA_PATH:-}" ]; then
  export DATABASE_URL="$(
    DATABASE_URL_INPUT="$DATABASE_URL" CA_PATH="$DATABASE_SSL_CA_PATH" node -e '
      const url = new URL(process.env.DATABASE_URL_INPUT);
      url.searchParams.set("sslmode", "verify-full");
      url.searchParams.set("sslrootcert", process.env.CA_PATH);
      process.stdout.write(url.toString());
    '
  )"
fi

npm run db:migrate
exec npm run start:api
