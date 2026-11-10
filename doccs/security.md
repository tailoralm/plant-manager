# Security

Every database resource is scoped to its owner, including nested child routes, sensor and alert targets, custom types, location history and files. Public system measurement types are read-only. Passwords use scrypt with per-password random salt. Authentication endpoints are rate limited. First registration takes a PostgreSQL advisory transaction lock; additional registrations require `ALLOW_REGISTRATION=true`.

Access cookies expire after 15 minutes; refresh sessions after 30 days. Both are HttpOnly and SameSite=Strict. Enable Secure cookies behind HTTPS using `COOKIE_SECURE=true`; local HTTP defaults to false. Mutating requests require an allowed Origin when supplied and a signed double-submit CSRF token. Password/email changes require the current password. Password changes and recovery revoke all refresh sessions. Logout revokes the current session.

Generate independent JWT, CSRF and 32-byte encryption keys using the setup script. Integration secrets use AES-256-GCM and are excluded from logs and responses. Back up the encryption key securely with the database: losing it makes stored integration credentials unusable. Regional Tuya hosts are allowlisted; callers cannot supply arbitrary URLs.

Uploads are limited to 10 MB and 40 megapixels. JPEG, PNG and WebP inputs are decoded, orientation-corrected, stripped of metadata and saved as WebP with a thumbnail. SVG and other formats are rejected. Generated filenames prevent traversal; photo downloads verify ownership and use private cache headers. No unauthenticated static upload directory exists.

Use a trusted HTTPS reverse proxy for remote/private-network access. PostgreSQL and Redis are not exposed by production Compose. Logs omit passwords, cookies, tokens and raw credential bodies. This application does not claim protection from a compromised home-server administrator.
