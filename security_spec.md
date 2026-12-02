# Security Specification — Venkatadri Apartments Maintenance Hub

## 1. Data Invariants

1. **4-Apartment Closed Boundary**: All building records (`contributions`, `specialCollections`, `advances`, `expenses`, `expenseRequests`, `services`, `vendorContacts`, `rotations`, `meetings`, `auditLogs`, `residents`, `buildings`) are readable ONLY by verified Google-authenticated users whose UID is listed in the building's authorized `memberUids` (bounded `<= 20`) or by the bootstrapped verified admin (`rsathishrajanml4788@gmail.com`).
2. **Master Gate Synchronous Revocation**: Single-document `get` and write checks verify active membership directly against `/buildings/venkatadri` (`memberUids`), ensuring revoked residents immediately lose access.
3. **Zero Silent Deletion**: Operational collections disallow `delete` (`allow delete: if false`). Records may only be transitioned to `status == 'void'` with a non-empty `voidReason` by an Admin, and `auditLogs` are strictly append-only (`allow update, delete: if false`).
4. **Tiered RBAC**:
   - **Tier 1 (Admin/Treasurer)**: Verified user in `/admins/{uid}` or verified bootstrap admin. Can modify building settings, contributions, expenses, services, contacts, rotations, meetings, member invites, and void records.
   - **Tier 2 (Verified Resident Member)**: Can view building data, create `expenseRequests`, update `expenseRequests` strictly on `votes`, `comments`, `status`, `updatedAt`, and append `auditLogs` strictly with `actorUid == request.auth.uid`.
5. **PII Isolation**: Resident email, phone number, and optional 4-digit quick PIN are stored strictly in `/residents/{uid}/private/contact`, readable and writable ONLY by `isOwner(uid)` or `isAdmin()`, with `allow list: if false`.
6. **Temporal & Structural Integrity**: Every `create` enforces `createdAt == request.time`, `updatedAt == request.time`, `hasAll`/`hasOnly` key allowlists, string `.size()` bounds, bounded arrays, and valid alphanumeric IDs via `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unverified Email Spoofing**: Request with `auth.token.email == 'rsathishrajanml4788@gmail.com'` and `email_verified: false` reading `/buildings/venkatadri`.
2. **Outsider List Scraping**: Verified non-member user listing `/expenses` or `/contributions`.
3. **PII Blanket Read**: Verified resident from `A2` attempting `get` on `/residents/<A1_uid>/private/contact`.
4. **Self-Assigned Admin Escalation**: Regular member creating `/admins/<own_uid>` or updating `role: 'admin'` on `/residents/<own_uid>`.
5. **Shadow / Ghost Field Injection**: Member creating an `/expenseRequests/req1` with an extra undeclared field `isPreApproved: true`.
6. **Silent Deletion Attempt**: Even an Admin calling `delete` on `/expenses/exp1` or `/auditLogs/log1`.
7. **Audit Log Tampering**: Any user attempting `update` on `/auditLogs/log1`.
8. **Identity Spoofing on Create**: Member creating `/expenseRequests/req2` with `createdByUid: 'other_resident_uid'`.
9. **Member Escalated Update on Request**: Regular member updating `estimatedAmount` or `voidReason` on `/expenseRequests/req1` instead of only `votes`/`comments`/`status`/`updatedAt`.
10. **Terminal State Mutation**: Regular member attempting to update an already `'void'` or `'completed'` expense request.
11. **Client Timestamp Forgery**: Creating an `/expenses/exp2` with backdated `createdAt` instead of `request.time`.
12. **Resource / ID Poisoning**: Creating `/expenses/<200_char_junk_id>` or passing a 200-character string into `monthKey` or a 30-element array into `memberUids`.
