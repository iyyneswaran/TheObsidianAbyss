# Account-first game entry

The application now opens at sign-in for visitors without a valid permanent account. The same screen offers account creation. Registration and login both lead to the lobby. Existing valid account sessions restore access on subsequent visits; logout returns to sign-in.

## Access boundaries

- A shared account provider checks `/auth/session` before mounting game screens. Gameplay, wizard selection, party, progression, settings and diagnostic routes require an account.
- The account screens use the citadel artwork, gold framing and typography of the game. Game navigation and Phaser scenes do not mount before authentication.
- Progression API reads and mutations resolve only account sessions. A guest cookie, fabricated token, revoked session or expired session does not grant access.
- Team reservations and cooperative WebSocket connections require the account profile as well as the existing browser seat cookie. An unavailable account service fails closed.
- Active game sockets recheck account validity every 60 seconds and close after revocation, expiry or account-service failure. The browser also refreshes its session on focus and every minute, and clears access after an authenticated API returns 401.
- Password hashing, opaque HttpOnly account cookies, HTTPS Secure cookies, SameSite cookies, origin checks and authentication rate limits remain in the existing account service. Authentication tokens are not stored in localStorage.
- Existing guest progression can still be linked during registration. The legacy `/session/guest` endpoint supplies a browser seat identifier; it no longer grants progression or team access by itself.

Static artwork and application bundles remain public web files. Account data and online gameplay are protected by server-side checks; hiding a client route is not treated as authorization.

## Verification

`tests/browser/auth-entry.spec.ts` verifies anonymous deep links, guest-only and forged-cookie API denial, protected mutations, registration validation, lobby entry, session restoration, logout revocation and subsequent login. Desktop, mobile, registration and authenticated-lobby screenshots are saved under `artifacts/auth-entry`.

Existing browser fixtures now create real isolated test accounts. Server integration fixtures cover authenticated co-op and reject team access without account services. Test data is created in disposable test schemas, not the development player database.

The [interface milestone](milestone-8.2.md) records the full run with 171 passing Vitest tests and 33 passing Chrome scenarios, including both account gateway tests.
