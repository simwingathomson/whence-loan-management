# Fixed owner authorization

## Operating model

WHENCE permits one authorized owner/Manager account to authenticate and use protected application functions. The sole owner identity configuration is the existing immutable `User.id` set as `WHENCE_OWNER_USER_ID`. Email is used only as the credentials login identifier. `UserRole` and `User.role` remain legacy metadata for this release; roles never authorize access or grant permissions. Loan agents are operational records, not login accounts. Existing account identifiers, financial records, and audit records are retained.

Set `WHENCE_OWNER_USER_ID` only in server-side environment configuration for each environment. Never use a `NEXT_PUBLIC_` variable, commit the value, log it, or expose it to client code. The value is an identifier, not a credential.

## Provisioning

Before enabling owner access, the owner must identify and explicitly confirm the immutable ID of the intended existing owner account through an approved administrative source. Verify that account is active using the authorized account-management process. Set the confirmed ID in server-side configuration for the intended environment. Do not infer it from email, role, seed inputs, or whichever account happens to exist.

The application fails closed if the setting is missing, the authenticated session ID does not match, the configured account is absent or inactive, or database verification fails. No public registration, password-reset, or ownership-transfer endpoint is provided. A change to the owner ID is an explicit owner-controlled recovery/configuration operation.

## Authorization boundaries

- Auth.js accepts credentials only for the configured account, then verifies its password and active status.
- Protected pages and API routes use the server-only owner authorization helper. API responses use 401 for unauthenticated requests, 403 for authenticated non-owner or inactive owner access, and 503 for configuration or verification failures.
- Each financial mutation repeats owner and active-account verification through its Prisma transaction client inside the same `Serializable` transaction as the mutation. The service obtains the authenticated session itself; callers cannot supply an actor ID or role.
- Successful financial audit events use the owner ID verified inside the transaction and commit atomically with the financial change.
- Only confirmed Prisma serialization conflicts (`P2034`) may be retried, with at most two retries after the initial attempt. Each attempt repeats authorization. Authorization, validation, duplicate, and business-rule failures are not retried.
- Cron notification processing remains independently protected by `CRON_SECRET`.

## Routine seeds and historical records

Routine seeds may prepare operational reference data but must not create, promote, reactivate, reset, or designate user accounts. Existing user records and their legacy role values remain unchanged for this release; role values are not authorization inputs and do not imply employee or agent login access.

## Recovery and operations

For a lost password, recover the existing owner account through an owner-controlled account recovery process without changing its ID or rewriting audit history. For a lost or incorrect owner ID setting, verify the intended existing account and update the server-side configuration through the controlled owner process. Missing or invalid configuration intentionally blocks access; never fall back to email or role.

Protect deployment secrets and database credentials through the hosting platform's server-side secret controls. Maintain protected database backups and an owner-controlled restoration procedure. The read-only inspection utility remains disabled until its database-enforced least-privilege requirements are satisfied.
