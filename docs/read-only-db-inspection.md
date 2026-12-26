# Read-only database inspection utility

## Purpose and current status

This utility is designed for authorized, aggregate-only inspection of the WHENCE database. It is not currently approved or usable against Prisma Postgres.

**Security blocker: Prisma Postgres does not meet the approved database-enforced least-privilege requirement through its documented access model. Keep the inspection utility disabled. No production database inspection is authorized.** The provider verifier and authoritative development/staging/production instance mapping are also unconfigured. Do not construct a Prisma client or attempt a database connection until the blockers and approval gates below are resolved.

## Prisma Postgres access-model blocker

Prisma's official documentation states that Prisma Postgres does not support custom PostgreSQL roles. Generated connection credentials have full access to their database. A second credential supplies another password for credential separation and rotation; it does not provide SELECT-only privileges or restrict access to particular tables, schemas, or roles.

Therefore, the dedicated SELECT-only database account required by the approved design cannot be provisioned using Prisma Postgres's documented access model. A separate URL variable or a second generated credential does not change those permissions. Do not place a Prisma Postgres full-access credential in `WHENCE_AUDIT_READONLY_DATABASE_URL` and treat it as read-only.

Official references:

- [Prisma Postgres FAQ: custom database roles](https://www.prisma.io/docs/postgres/faq#can-i-create-my-own-database-roles)
- [Prisma Postgres connection permissions](https://www.prisma.io/docs/postgres/database/connecting-to-your-database#access-and-permissions)

## Identity and environment status

The provider-specific runtime identity verifier and authoritative development/staging/production environment-to-instance mapping are not implemented. The known connection host and database name do not establish which Prisma resource is connected. The current utility intentionally fails before constructing `PrismaClient` because the verifier and selected environment mapping are absent.

The environment label is only the requested target; it cannot prove database identity. Do not bypass the fail-closed boundary or invent provider APIs, resource identifiers, or environment mappings. No provider identity or mapping is implied by this document.

## Transaction-mode status

PostgreSQL supports `SET TRANSACTION READ ONLY` as a transaction access mode ([PostgreSQL `SET TRANSACTION`](https://www.postgresql.org/docs/current/sql-set-transaction.html)). However, compatibility of this command with the current Prisma ORM v6 interactive transaction and `$executeRaw` path is **unconfirmed**. Prisma v6 documents interactive transaction options for timeout and isolation level, but not a read-only option. Its raw-query documentation says prepared statements support only a subset of statements and specifically notes that `START TRANSACTION` is not permitted ([Prisma v6 transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions), [Prisma v6 raw queries](https://www.prisma.io/docs/orm/v6/prisma-client/using-raw-sql/raw-queries#executeraw)). Do not assume the utility's fixed command works on Prisma Postgres or consider it a substitute for a read-only database role.

Provider or Prisma confirmation is required before relying on transaction-level enforcement. No database test has been performed or is authorized by this document.

## Required safeguards and invocation

The intended utility requires:

- `WHENCE_AUDIT_READONLY_DATABASE_URL`, supplied only after a compatible, separately approved provider/security design exists. It must never fall back to `DATABASE_URL` or `DIRECT_URL`.
- An explicit target label: `development`, `staging`, or `production`.
- A real provider-specific verifier and authoritative environment-to-instance mapping. Missing configuration must stop execution before Prisma Client construction; a mismatch must stop inspection before aggregate queries.
- A database-enforced, least-privilege read-only account. Prisma Postgres's documented credentials do not satisfy this requirement.

Example invocation is shown only to document the interface; it is not permission or guidance to run against Prisma Postgres:

```powershell
npx tsx scripts/read-only-db-inspection.ts --environment development
```

## Intended aggregate output

If a separately approved provider/security design resolves the blockers, the fixed inspection definitions are intended to return only aggregates and sanitized exception counts:

- User account totals grouped only by active/inactive state; role values are legacy metadata and must not be treated as permissions or employee/agent login categories. No user records or personal fields are returned.
- Operational table totals and fixed relationship exception counts, including cross-loan allocation mismatches.
- `_prisma_migrations` total, applied, unresolved-failure, and rolled-back counts.
- Financial mismatch counts derived from existing payment/allocation logic only. No new interest, schedule, charge, rounding, status, or overdue formulas are authorized.
- Audit record totals and records without actor IDs. Actor validity and payment-audit coverage remain pending approved definitions and are not reported as exceptions.

No individual borrower, loan, installment, payment, allocation, or audit records may be returned. All query definitions must remain fixed; command-line input must not accept arbitrary SQL, models, fields, or filters.

## Query cost and sensitive-data handling

Aggregate counts and relationship/reconciliation checks may still scan large tables. Review table sizes, provider limits, and query plans before any future authorized inspection. Treat aggregate output as operationally sensitive. Never print or include connection strings, usernames, passwords, tokens, or environment-variable values in source, documentation, command output, tickets, or logs. Errors must remain sanitized.

## Approval gates and stop conditions

1. Keep this utility disabled while Prisma Postgres cannot meet the approved least-privilege requirement.
2. Any proposal to weaken the database-enforced least-privilege requirement or change database providers requires separate approval. Neither is approved here.
3. Obtain authoritative non-secret environment-to-instance mapping and provider confirmation of a reliable runtime identity-verification method.
4. Resolve the Prisma v6 `SET TRANSACTION READ ONLY` compatibility question through provider/Prisma confirmation before relying on it.
5. Obtain approved audit completeness definitions; those checks remain pending until then.
6. Review query cost and the final implementation under the approved provider/security design.
7. Obtain separate explicit authorization before any database connection or inspection. **No production database inspection is authorized.**

Stop if any security requirement, identity check, permission, transaction safeguard, or approval gate is missing or uncertain. Never fall back to application credentials or try another database URL.
