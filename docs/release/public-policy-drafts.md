# Public policy drafts — HelloPoetry 1.0 controlled beta

**Draft for product-owner and legal review. Do not publish as-is.** Replace
every bracketed field with verified information. The implementation confirms
data categories and technical flows, but does not establish legal identity,
lawful basis, jurisdiction, retention schedule, provider terms, or legal
compliance.

These drafts are for an invite-only beta, not public release. The app does not
currently implement invitation controls; access must be effectively restricted
at both frontend and API boundaries before inviting users. The operator must
decide and counsel must review the beta duration, service availability,
continuity, content preservation and support expectations. No availability or
retention guarantee is asserted here. Do not publish until the access gate is
verified and all bracketed fields are completed.

## Confirmed implementation facts to account for

The backend schema stores account email, password hash, display name, nickname,
biography, optional avatar URL, role/status and account timestamps; poem title,
excerpt, text, tags, visibility, moderation state, optional audio URL and
timestamps; comments/replies, likes, saved poems, collections, friendship
requests/relationships, blocks, mentions, notifications, sanctions and device
sessions. Session rows store a refresh-token hash and lifecycle timestamps;
browser cookies carry authentication tokens. The frontend stores meaningful
unsaved poem-form recovery snapshots in browser local storage keyed to the
signed-in account. Avatar/audio use presigned upload mechanisms to S3-compatible
object storage and media URLs/CDN allowlists.

Operational logs can include request identifiers, method/path, status/timings
and authenticated user/role context; error records may include error messages.
Exact log content, provider retention, access and deletion are not confirmed.
The repository does not confirm a production email, analytics, payment,
advertising, or customer-support provider. The frontend also has an optional
`VITE_ERROR_TELEMETRY_URL`: when configured, its route error page sends a
timestamp, current path, displayed error message/description, the raw route
error object, and status/code where available; it also writes the payload to the
browser console. Whether this endpoint is configured, who receives it, and the
endpoint's retention/access practices must be confirmed by the owner. Do not
claim these services are or are not used in production until the owner verifies
infrastructure configuration.

## 1. Privacy notice — draft

**Controller/operator:** `[legal name or responsible operator]`

**Privacy contact:** `[verified email/form/address]`

**Effective date:** `[date]`

**Service and territories:**
`[describe service availability and applicable jurisdictions]`

HelloPoetry lets people publish and discover poetry, manage profiles, interact
with other readers, and use collections and notifications. To operate those
functions, the service may process account identifiers and profile information;
authentication/session data; poems and associated metadata; comments, reactions,
social relationships and blocks; moderation records; and uploaded avatar/audio
media. Public visibility depends on the selected poem visibility and moderation
state. A poem saved for recovery before server persistence may remain in the
browser's local storage until the user or browser clears it.

The service uses this information for account access, publication and display,
social interactions, notifications, moderation, abuse prevention, security and
service maintenance. The operator must state the applicable legal bases and
purposes by jurisdiction: `[owner/legal counsel to complete]`.

Authentication uses browser cookies. Authentication cookies are HttpOnly; the
CSRF token cookie is readable by the frontend. Production cookie flags depend on
the deployed origin/cross-site settings. Unsubmitted poem recovery data is held
in browser local storage on that device. Do not use a shared device for private
writing without considering that browser storage.

Media is uploaded using signed requests to the configured object-storage
provider and may be served through a configured public media origin/CDN.
Backend/database, hosting, CDN, object storage, email (if enabled externally),
and monitoring subprocessors must be listed after the production stack is
confirmed: `[provider names, locations, purposes, links and transfer details]`.

Retention is not defined by the repository. The operator must publish periods or
criteria for account data, poems/comments, moderation/sanction records,
sessions, media objects, database backups, and operational logs:
`[owner to set; do not infer values]`.

To request access, correction, deletion, or other rights, contact
`[privacy contact]`. Include the verification steps, response process,
exceptions, and applicable regulator details only after review for the service's
jurisdictions: `[owner/legal counsel to complete]`.

## 2. Terms of use — draft

**Operator:** `[legal entity/responsible person]` · **Effective date:** `[date]`
· **Jurisdiction:** `[legal review]`

**Beta notice to review:** HelloPoetry is offered to invited beta participants
while the operator evaluates the service. The operator must define whether
availability, continuity, feature stability, content preservation, and the right
to suspend or end beta access are limited, and must have counsel review the
wording: `[owner/legal review]`.

By using HelloPoetry, you agree to use the service lawfully, protect your
account, and not abuse, harass, impersonate, compromise, or disrupt other users
or the service. You retain any rights you hold in content you submit and grant
the service only the license needed to host, store, transform for display, and
distribute that content according to your visibility settings. Exact license
scope, duration, territory and termination effect require owner/legal review:
`[complete]`.

You are responsible for having rights to submit poems, comments, avatars, audio
and other material. Do not submit unlawful content or content that violates the
Community Guidelines. The service provides visibility controls, but unlisted
content may be accessible to anyone who receives its link; private and
friends-only behavior is subject to the actual account and relationship state.

The service may reject, restrict, or remove content and may suspend or ban
accounts under the moderation procedures. Publish the appeal path, response
times and responsible contact only after they are established:
`[owner to define]`. Account closure and data deletion instructions are in the
separate procedure below; the legal effect and any exceptions need review.

Disclaimers, service availability, liability limits, dispute resolution, age
requirements and governing law are not inferable from the source code:
`[owner/legal counsel to complete]`.

## 3. Community guidelines — draft

HelloPoetry is for sharing and discovering poetry. Be respectful of authors and
readers. Do not harass, threaten, target, impersonate, expose private
information, spam, evade blocks or sanctions, or upload content you do not have
the right to share. Use poem visibility settings thoughtfully and respect the
author's selected audience. Do not use comments or mentions to abuse or evade a
user's boundaries.

Users can block and unblock accounts in the interface. Blocking affects
interactions/visibility according to the current application behavior; do not
promise broader protections than the product implements. Reports, appeals,
prohibited-content categories, escalation and response standards are not
confirmed by the repository: `[owner to define before publication]`.

## 4. Moderation procedure — draft

The implementation provides moderator/admin roles, poem review states,
rejection/removal actions, comment moderation states, and user suspension/ban
sanctions with recorded reason and time fields. Regular authors' published poems
enter moderation; moderator/admin publications may be approved directly.
Moderation actions can affect content visibility and user write access.

Operational procedure to publish:
`[who reviews, queue coverage, evidence standard, notice to user, appeal channel, target response times, emergency escalation, conflict-of-interest handling and record-retention schedule]`.
The code supports actions; it does not establish staffing, service levels, an
appeals guarantee, or notification delivery beyond current in-app behavior.

## 5. Support policy — draft

Support channel: `[verified address/form]`

Supported languages and hours: `[owner to specify]`

Target initial response: `[owner to specify; no SLA is currently evidenced]`

Users may contact support for account access, privacy requests, abuse concerns,
moderation questions and service defects. The owner must establish identity
verification, escalation for security/privacy incidents, and handling of
requests involving another user's data. Do not tell users to contact an
unconfigured channel.

## 6. Account and data deletion request — draft procedure

1. User submits a request through `[verified support/privacy channel]` and
   identifies the account using
   `[approved identity-verification method; never request a password]`.
2. Operator verifies account control, records the request and acknowledges it
   using a process and timeline approved for applicable jurisdictions:
   `[owner/legal review]`.
3. Operator assesses scope and legal/safety exceptions, including content and
   moderation records, and communicates any limits: `[owner/legal review]`.
4. Authorized operator uses an approved process to disable/remove the account
   and handle related poems, comments, media, sessions, social links,
   notifications, database backups, logs and object storage. The repository does
   not provide an end-user deletion route or define a complete purge workflow;
   do not claim automatic deletion.
5. Operator records completion, residual copies/backup expiry and any retained
   data with the approved schedule: `[owner to define]`.

Before publication, confirm whether the service offers self-service account
deletion. Current source inspection did not establish a public deletion
endpoint/UI; deletion is therefore described here as a support-mediated draft
process, not an available product feature.
