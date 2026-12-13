# Secrets and encryption keys (T-131)

Every secret lives in the environment (`.env` locally, the secret store in production). None is in the code or the database, except webhook secrets, which partners need to verify our calls.

## National IDs are encrypted at rest

`PatientProfile.nationalId` is stored encrypted with AES-256-GCM. The rest of the code never sees this: `src/server/db.ts` encrypts it on the way into the database and decrypts it on the way out, for every query and nested include. The seed and maintenance scripts use the same wrapper, so no path writes a plain ID.

- The encryption is deterministic (the IV is derived from the value with an HMAC). The same ID always gives the same stored text, so the unique index and "find the patient with this national ID" still work. The only thing it reveals is whether two rows hold the same ID, which the unique index needs anyway.
- A stolen database file or backup shows no national IDs without the key.
- Each stored value starts with `enc:<key id>:`, so the server knows which key wrote it.
- Copies of source rows kept inside import previews and quarantine items (JSON columns) are not encrypted yet. Treat old import batches as sensitive; clearing them after a set time is part of the retention plan.

Key setting: `FIELD_ENCRYPTION_KEYS="v2:<64 hex>,v1:<64 hex>"`. The first key encrypts, every listed key decrypts. Production refuses to start without it.

## Rotating each secret

| Secret | How to rotate | What users notice |
|---|---|---|
| `FIELD_ENCRYPTION_KEYS` | Put the new key first (`v2:new,v1:old`), deploy, run `npm run rotate-field-key` until it prints `0 left on old keys`, then remove `v1`. Keep the old key with the backups made before the rotation. | Nothing. |
| `SESSION_SECRET` | Move the current value to `SESSION_SECRET_PREVIOUS`, set a new `SESSION_SECRET`, deploy. Remove `SESSION_SECRET_PREVIOUS` after 8 hours (one session lifetime). | Nothing. In an emergency skip the previous step: everyone is signed out at once. |
| `RX_SIGNING_SECRET` | Add the current value to `RX_SIGNING_SECRET_PREVIOUS` (comma-separated), set a new one. Keep previous values for as long as old prescriptions can be checked. | Nothing. Old prescriptions still verify. |
| Partner API keys | Create a new key for the partner, let them switch, then revoke the old one (admin API keys page). | Partner switches keys. |
| Webhook secrets | `POST /api/admin/webhooks/{id}` or the partner's `POST /api/partner/webhooks/{id}` returns a new secret once. The old one stops at once. | Partner updates their receiver. |
| `PAYMOB_HMAC_SECRET`, `FAWRY_SECURE_KEY` | Generate a new one in the gateway's dashboard and update the setting the same minute. | Callbacks during that minute are retried by the gateway. |
| `CRON_SECRET` | Update the scheduler and the setting together. | Nothing. |
| `ANTHROPIC_API_KEY` | Create a new key in the provider console, update the setting, delete the old key. | Nothing (the AI fallback covers a failed call). |

Rotate every secret at least once a year, and at once when someone with access leaves or a leak is suspected. Each rotation is written in the change log with the date and who did it.
