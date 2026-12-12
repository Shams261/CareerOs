# Security policy

Silsila (formerly CareerOS) serves one allowlisted Google account (`OWNER_EMAIL`). It is not a multi-tenant authentication system. The controls and their limits are described in [security architecture](docs/engineering/security.md). HTTPS, least-privilege PostgreSQL credentials, a secret store and tested backups are required for a real deployment ([deployment guide](docs/engineering/deployment.md)).

Do not publish credentials, database dumps, exploit details containing private data, or personal records in public GitHub issues. Contact repository owner `@Shams261` privately through an agreed secure channel to arrange disclosure. A private reporting endpoint and response SLA have not yet been established; do not assume GitHub private vulnerability reporting is enabled.

If a secret is exposed: revoke/rotate it first, contain access, review the exposure scope and access logs, then coordinate repository history cleanup if needed. Deleting a file from the latest commit does not remove it from Git history. Do not paste tokens into chat or issue comments.

See [security architecture](docs/engineering/security.md) for the controls and [operations](docs/engineering/operations.md) for response steps. No security audit or compliance certification is claimed.

## Google Calendar credentials (WI-006)

Google refresh tokens are stored only as AES-256-GCM ciphertext. The key (`CALENDAR_TOKEN_ENCRYPTION_KEY`) lives only in the environment/secret store, never in PostgreSQL or the repository. If the key or a token is exposed:

1. Revoke Silsila in the Google account's third-party access settings.
2. Rotate the key and the OAuth client secret in Render's environment and redeploy.
3. Reconnect (Settings → Google Calendar).

Tokens are never sent to the browser or written to logs. The push webhook accepts only registered channel IDs with a matching hashed token, and returns no data.

## Sign-in, sessions and push keys (WI-008)

- **Lost device or suspected session theft:** from a device you still hold, Settings → You → Signed in → Devices → **Sign out other devices**. Without one, revoke every session in the database: `psql '<Supabase session-pooler URL>' -c 'UPDATE "Session" SET "revokedAt" = now() WHERE "revokedAt" IS NULL'`, then sign in again. A revocation made in SQL takes effect within a minute (the server keeps a resolved session for 60 seconds), or at once after a redeploy.
- **`AUTH_SECRET` exposed:** rotate it; only sign-ins in progress are affected.
- **Google client secret exposed:** rotate it in Google Cloud, put it in Render's environment and redeploy, then reconnect Calendar.
- **VAPID private key exposed:** generate a new pair, deploy, and turn notifications on again on each device (old subscriptions stop working).
- **`CRON_SECRET` exposed:** rotate it in Render's environment, in both cron-job.org jobs, and in the repository secret `CRON_SECRET` (the backup scheduler workflow).
- **Database password exposed:** reset it in Supabase, then update `DATABASE_URL` in Render's environment (redeploy, wait for `success`) and the repository secret `BACKUP_DATABASE_URL`.
- **Backup key exposed:** the age private key opens every backup artifact kept (35 days). Make a new key pair, put the new public key in `BACKUP_AGE_RECIPIENT`, and delete the old artifacts from Actions.
- **`OPENROUTER_API_KEY` exposed:** revoke it on OpenRouter, put a new one in Render's environment and redeploy.

Every rotation through Render's environment is live only when Render's deployment shows `success`.
