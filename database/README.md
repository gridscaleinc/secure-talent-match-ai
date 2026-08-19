# Database Configuration

This directory contains database bootstrap files for Secure Talent Match AI.

Current project status:

- The running MVP service still stores API state in memory and browser workspace state in `localStorage`.
- PostgreSQL can now be started locally with Docker Compose and initialized from `database/postgres/001_schema.sql`.
- The app does not read `DATABASE_URL` yet, so the database is ready for persistence work but is not used by `npm start`.

## Files

- `postgres/001_schema.sql`: PostgreSQL schema for local Docker and future shared environments.
- `sqlite/001_schema.sql`: SQLite schema for local PoC validation.
- `../docker-compose.yml`: Local PostgreSQL service using the official PostgreSQL image.
- `../.env.postgres.example`: Safe PostgreSQL environment template.

## Docker PostgreSQL

Start PostgreSQL:

```powershell
docker compose up -d postgres
```

Equivalent npm helper:

```powershell
npm run db:up
```

On the first startup of a fresh Docker volume, PostgreSQL automatically executes:

```text
database/postgres/001_schema.sql
```

Verify the schema:

```powershell
docker compose exec postgres psql -U secure_talent_app -d secure_talent_match_ai -c "SELECT version, applied_at FROM schema_migrations;"
docker compose exec postgres psql -U secure_talent_app -d secure_talent_match_ai -c "\dt"
```

Equivalent migration check:

```powershell
npm run db:verify
```

Stop the database without deleting data:

```powershell
docker compose down
```

Equivalent npm helper:

```powershell
npm run db:down
```

Reset the local database volume and rerun initialization:

```powershell
docker compose down -v
docker compose up -d postgres
```

## Environment

`docker-compose.yml` has local defaults so it can start without a separate env file:

```text
POSTGRES_DB=secure_talent_match_ai
POSTGRES_USER=secure_talent_app
POSTGRES_PASSWORD=secure_talent_dev_password
POSTGRES_PORT=5432
```

For personal overrides, copy `.env.postgres.example` to `.env.postgres.local` and pass it explicitly:

```powershell
Copy-Item .env.postgres.example .env.postgres.local
docker compose --env-file .env.postgres.local up -d postgres
```

Keep real passwords in local env files only.

## Manual PostgreSQL Initialization

If using a PostgreSQL server outside Docker, create a database and run:

```powershell
psql "postgresql://secure_talent_app:replace-with-password@127.0.0.1:5432/secure_talent_match_ai" -f .\database\postgres\001_schema.sql
```

The SQL records `001_schema` in `schema_migrations`.
