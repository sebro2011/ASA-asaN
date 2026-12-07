# Database changes and migration safety

`migrations/` contains **forward-only** migrations with unique 14-digit versions.
`rollbacks/` contains destructive, manual recovery scripts; the migration runner
must never discover those files. Back up the database and storage bytes before
any schema change. No application startup applies these migrations.

## New / empty projects

After enabling Supabase Auth, review the migrations and run `supabase db push`
against your intended project. This applies the complete workspace, L.I.F.E.,
Guardian, community, and news sequence, not just the L.I.F.E. mirror.
`cosmovision.sql` is a separate, optional schema and is applied manually.

Run `npm run test:review` first. The migration test discovers **every** forward
SQL file in lexical order and applies them to a fresh embedded PostgreSQL with
stand-ins for Supabase's managed `auth` and `storage` objects. This verifies SQL
composition, not a live project's extensions, existing data, or migration ledger.

## Existing projects — stop before using `db push`

The December 2026 review repairs duplicate historical version numbers. If any
old file was applied manually or recorded by the CLI, **do not blindly push the
renamed files**. Inspect the remote migration history and actual schema first;
reapplying the community migrations, for example, is not idempotent.

| Previous file | Forward file now |
| --- | --- |
| `20261105_nova_workspace.sql` | `20261105000000_nova_workspace.sql` |
| `20261105_nova_workspace_storage.sql` | `20261105000001_nova_workspace_storage.sql` |
| `20261106_nova_search.sql` | `20261106000000_nova_search.sql` |
| `20261107_nova_knowledge_rag.sql` | `20261107000000_nova_knowledge_rag.sql` |
| `20261108_nova_life.sql` | `20261108000000_nova_life.sql` |

Take a backup; compare `supabase migration list` with the verified remote schema;
then use the CLI's `migration repair` only for versions whose SQL is already
fully applied. Old duplicate versions cannot establish whether both workspace
and storage SQL ran: inspect the bucket and policies separately. Rehearse the
reconciliation against a non-production copy and obtain operator approval.
This change does **not** repair a remote ledger or apply any SQL automatically.

Manual rollbacks are recovery building blocks, not a complete reverse of the
current migration chain. Later migrations may depend on the affected tables or
functions. Prefer restoring a tested backup; never run a rollback during deploy.
