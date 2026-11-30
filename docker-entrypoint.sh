#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  npx prisma db push --schema=backend/prisma/schema.prisma
fi

exec "$@"
