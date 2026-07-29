# Database Configuration

This directory contains the database bootstrap files for Secure Talent Match AI.

Current project status:

- The running MVP service is still mostly in-memory and file-based.
- The product architecture targets SQLite for a local PoC.
- PostgreSQL is the recommended upgrade path for enterprise pilots.

## Files

- `sqlite/001_schema.sql`: SQLite schema for local development and PoC usage.
- `postgres/001_schema.sql`: PostgreSQL schema for shared environments and enterprise pilots.

## Environment Variables

Use `.env.example` as the safe template and put real values in `.env`.

```text
DB_CLIENT=sqlite
DATABASE_URL=file:./data/secure-talent-match-ai.sqlite
DB_MIGRATIONS_DIR=./database/sqlite
```

For PostgreSQL:

```text
DB_CLIENT=postgres
DATABASE_URL=postgresql://secure_talent_app:replace-with-password@127.0.0.1:5432/secure_talent_match_ai
DB_SSL=false
DB_POOL_MIN=1
DB_POOL_MAX=10
DB_MIGRATIONS_DIR=./database/postgres
```

## Initialization

SQLite:

```powershell
New-Item -ItemType Directory -Force data | Out-Null
sqlite3 .\data\secure-talent-match-ai.sqlite ".read .\database\sqlite\001_schema.sql"
```

PostgreSQL:

```powershell
createdb secure_talent_match_ai
psql "postgresql://secure_talent_app:replace-with-password@127.0.0.1:5432/secure_talent_match_ai" -f .\database\postgres\001_schema.sql
```

## Notes

- Store resumes, parsed raw text, exports, and generated files on disk under `STORAGE_ROOT`, not directly in the database.
- Store database references to those files in tables such as `resume_documents`.
- Avoid storing unnecessary personal information. Use sanitized text where possible.
- Keep audit logs append-only.
