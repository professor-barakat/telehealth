# Mobile API (T-086)

The mobile app talks to the same server as the website, under the versioned path `/api/v1`.

## Signing in

```
POST /api/v1/auth/token
{ "email": "ahmed.hassan@email.com", "password": "Demo@1234" }
```

The answer has `token`, `tokenType: "Bearer"`, `expiresAt` and the user. Send the token on every call:

```
Authorization: Bearer <token>
```

- An account with 2FA gets `401` with `details.mfaRequired: true`. Ask for the 6-digit code and send the same request again with `"totp": "123456"`.
- Wrong passwords count toward the same lockout as the website (5 tries, 15 minutes).
- The token lasts one shift (8 hours), like a web session. When it runs out the app signs in again.
- "Sign out everywhere" on the website, a password or 2FA change, or an admin switching the account off ends the token at once (the server checks `sessionVersion` and the account status on every call).
- The token is never stored in a cookie, so cookie-based attacks on the website don't apply to it. The app keeps it in the phone's secure storage (Keychain on iOS, Keystore on Android).

## Everything else

Every website API route is also served under `/api/v1`: `/api/v1/appointments` is `/api/appointments`, `/api/v1/auth/me` is `/api/auth/me`, and so on. The same role and record checks apply (see `rbac.md`). Responses carry `API-Version: 1`.

When a route has to change in a way that breaks the app, the old behaviour stays under `/api/v1` and the new one goes under `/api/v2`, so phones that haven't updated keep working.

## Push notifications

| Call | What it does |
|---|---|
| `POST /api/v1/devices` `{ token, platform: "ios" \| "android" \| "web", appVersion? }` | Register this phone after sign-in, and again whenever the push token changes. |
| `GET /api/v1/devices` | The user's registered phones. |
| `DELETE /api/v1/devices` `{ token }` | At sign-out, so the phone stops getting pushes. |

- Every in-app notification of type appointment, reminder or result is also pushed to each registered phone, through the outbox (so failures are retried).
- A push shows on the lock screen, so it says only that something new is waiting, never a result or a diagnosis.
- Users can turn push off in their notification settings like SMS and e-mail (channel `push`).
- If a phone signs in with another account, the token moves to the new account.
- When the push service says a token is gone (the app was uninstalled), the token is deleted.

The push provider is chosen with `NOTIFY_PUSH_PROVIDER`. Only `fake` ships: it records pushes in the log so the whole flow runs without accounts. Sending to real phones needs a Firebase Cloud Messaging project and its server key, which is a deployment step.
