# Change or recover the shared teacher password

Use **Tools → LehrerMaps-Konto → LehrerMaps-Passwort ändern** in an authenticated LehrerMaps session. New passwords are entered only in the masked in-app form, never in chat, terminal commands or environment files. Passkeys are not part of this change.

## Forgotten password: owner-assisted recovery

1. Keep the owner's existing authenticated session open. Verify the owner's identity through a trusted channel.
2. After deploying this feature, an authorized server operator runs `node server/scripts/issue-password-recovery.mjs` from the project root. This creates one 30-minute, single-use grant and invalidates earlier grants. **The command intentionally prints a secret link: do not copy it into logs, issues or chat.** Deliver it privately to the verified owner.
3. Open the link on the device with the existing session. The app immediately removes the fragment from its URL. The grant alone cannot log in; the owner must still have a valid teacher session.
4. Enter and confirm a unique 15–128-character passphrase. Success retains this device's session; all older sessions and grants become invalid.

`APP_PUBLIC_URL` defaults to the canonical HTTPS LehrerMaps URL. For isolated testing only, configure a localhost origin and a temporary `SQLITE_PATH`. The CLI never creates or migrates the schema; deploy and initialize it first. If no valid session remains, this workflow cannot recover access: do not weaken the authentication gate or edit the DB manually.

## Security and operations

- SQLite stores only salted asynchronous scrypt credentials (`N=32768, r=8, p=3`, 64 MiB max memory) and SHA-256 grant hashes. At most two KDF jobs run concurrently; requests are rate-limited. No composition rules or trimming; 15–128 Unicode code points, at most 1024 UTF-8 bytes.
- Before first rotation, the configured legacy password and versionless teacher JWTs still work. Afterwards, the old environment password is never accepted; every JWT must match the stored monotonically increasing auth version. Enabled terminal sockets disconnect on rotation.
- Presentify capture, snapshots, exports and drawing shortcuts stop before the credential form appears, and do not auto-resume. This cannot prevent external OS screen recording.
- User-data backups use their existing explicit table allowlist and exclude both auth tables. Protect filesystem/database backups separately because they contain credential hashes.
- Deployment checks use a locally signed 120-second JWT and read the credential version from SQLite in read-only mode. Tokens flow through stdin rather than command arguments. No public mint endpoint exists.

## Rollback boundary

The credential tables are durable security state, not disposable migration data. **Do not downgrade to a legacy auth implementation after rotation:** it would restore the forgotten environment password and accept invalidated JWTs. Roll back only to code that enforces the stored hash and auth version, or forward-fix this implementation. Never drop auth tables or manually reset their version. No production password or recovery grant is changed merely by deploying this feature.
