# agentpad and AGPAD

The project name is **agentpad**, and its token ticker is **AGPAD** (displayed as **$AGPAD**). Package names use `agentpad` and
`agentpad-web`.
Application copy, metadata, wallet sign-in text and docs use the new branding.
Existing engine rule identifiers, asset paths and configuration
keys remain compatible with existing installations. The payout mint setting
is now `PAYOUT_AGP_MINT` in `web/.env.local`.

The website is **https://tryagentpad.xyz** and the X page is
**https://x.com/agentpadai**. Set `NEXT_PUBLIC_SITE_URL=https://tryagentpad.xyz`
on the web service, `AUTH_DOMAIN=tryagentpad.xyz` and
`CORS_ORIGIN=https://tryagentpad.xyz` on the API service. These deployment settings
are not changed automatically by repository edits. Configure the API hostname
through `NEXT_PUBLIC_API_URL`; do not assume an API subdomain exists.

Old browser session, agent-selection, preference and pending-launch keys are
read and migrated to the `gamine` namespace. Signing out and clearing a
pending launch also remove its old key. Signed pending launch bytes are kept
unchanged. Saved payout plans can still read their previous mint field.

The migration runner copies the previous applied-migration ledger into
`gamine_migrations`, so an existing database does not replay schema changes.
The original agent-ID hash domain and old on-chain memo parsing remain for
compatibility with existing identities and transaction history.

Docker uses `gamine-pgdata` and `gamine` database credentials by default for a
fresh setup. Existing installations must set `POSTGRES_USER`, `POSTGRES_PASSWORD`,
`POSTGRES_DB` and `POSTGRES_VOLUME_NAME` to their existing values, and keep
`DATABASE_URL` consistent, to reuse their database. No database or volume was
modified by the branding edits.

The local checkout is at `/home/pikoo/Desktop/agentpad `;
renaming the project branding does not move the workspace or its database file.
