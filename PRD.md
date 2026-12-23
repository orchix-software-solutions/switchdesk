# Switchdesk: Product Requirements Document

**Version:** 1.0
**Date:** 2026-12-15
**Author:** Parit Bhardwaj
**Status:** Draft, for review

## 1. Summary

Switchdesk is one dashboard and one public API for running several projects. You create a project, get an API key and an API secret, and connect that project's code to Switchdesk. From then on, its support tickets arrive in one shared inbox, and its features can be switched on or off from one screen. It is a single repo, deployed once to a live URL, with Supabase providing the Postgres database and email/password sign-in.

### Decisions to confirm

The PRD assumes the left column. Changing any of these later costs more than changing it now.

| Assumed | Alternative | Why this default |
|---|---|---|
| Anyone can sign up, and each account sees only its own projects | Close sign-up so only you can log in | Same build either way; closing sign-up is a Supabase setting |
| Tickets can only be created from a project's **server**, using the secret | Allow tickets directly from browser or mobile code | A key in browser code can be copied by anyone and used to flood the inbox |
| A feature is simply **on or off** per project | Percentage rollouts, per-user targeting | You asked to include or remove features per project, which on/off covers |
| Staging and production are two separate projects | Built-in environments inside a project | No extra concept to build or learn |
| Hosted on Vercel | Render, Cloudflare or a VPS | Least setup for a Next.js app |

## 2. Problem

**Today:** every project needs its own support form, ticket storage and admin screen. Turning a feature off for one project means changing code or environment variables and redeploying.

**Pain points**
1. Support requests are scattered, so some are missed.
2. The same ticket system gets rebuilt for each project.
3. There is no single view of which project has which feature.
4. Removing a feature from one project needs a deployment.

**Impact:** repeated work on each new project, slower replies, and risky deployments for what should be a switch.

## 3. Goals

| Goal | Target | How it is measured |
|---|---|---|
| Fast setup | First successful API call within 3 minutes of creating a project | `projects.created_at` to first `api_secrets.last_used_at` |
| One place for support | Every ticket from every connected project is in the inbox | Tickets accepted by the API equal tickets stored |
| Control without deploying | A feature change reaches projects within 60 seconds | Timed end-to-end test |
| Safe access | No project can read or change another's data | Automated isolation tests, run on every change |

**Not in scope:** billing, live chat, a customer-facing help centre, AI replies, native mobile apps, and published SDK packages. A short copy-paste snippet replaces the SDK.

## 4. Users

**Owner** (uses the dashboard). A developer running several client or personal projects. Wants to see what needs attention, reply quickly, and switch features without opening a codebase. Highly technical, often on a laptop, sometimes on a phone.

**Connected project** (uses the API). The server code of each project. Needs predictable responses, clear errors, and safe behaviour when Switchdesk cannot be reached.

People who submit tickets never sign in to Switchdesk. They use the form inside the connected project.

## 5. Features

**P0** is required for launch, **P1** follows soon after, and **P2** waits until there is a real need.

### FR-001: Email and password accounts (P0)

As an owner, I want a secure account so that only I can see my projects.

- [ ] Sign up, confirm email, log in, log out, request a reset link, and set a new password all work.
- [ ] Passwords need at least 10 characters. Password managers and pasting work.
- [ ] Sign-up, login and reset messages never reveal whether an email is registered.
- [ ] Signed-out visitors to a dashboard page go to login, then return to the page they wanted.
- [ ] An expired confirmation or reset link explains the problem and offers a new one.

### FR-002: Projects (P0)

As an owner, I want to add a project with a name and description so that I can connect it.

- [ ] Name is required (2 to 60 characters). Description is optional (up to 500).
- [ ] Creating a project goes straight to its Connect screen with credentials ready.
- [ ] Name and description can be edited.
- [ ] Deleting requires typing the project name, states how many tickets will be lost, and stops API access immediately.

### FR-003: API key and secret (P0)

As an owner, I want credentials for each project so that its code can use the API.

| | API key | API secret |
|---|---|---|
| Format | `sd_key_…` | `sd_secret_…` |
| Safe in browser code | Yes | **Never** |
| Can do | Read features marked browser-visible | Read all features; create and manage tickets |
| Shown | Any time | Once, when created |
| Stored as | Plain text | SHA-256 hash and last 4 characters |

- [ ] Both are generated with at least 256 bits of cryptographic randomness.
- [ ] The secret screen says it will not be shown again, has a copy button, and asks for confirmation before closing.
- [ ] The secret can be replaced. The owner chooses whether the old one stops now or in 24 hours.
- [ ] The dashboard shows when the secret was last used, accurate to 5 minutes.

### FR-004: API authorization (P0)

As an owner, I want every API request checked so that projects stay separate.

- [ ] Every `/api/v1` request needs `Authorization: Bearer <key or secret>`.
- [ ] The project is always determined from the credential, never from the URL or body.
- [ ] A missing, unknown, expired or replaced credential returns `401`.
- [ ] An API key used for a secret-only action returns `403`.
- [ ] Another project's ticket ID returns `404`, the same as an ID that does not exist.
- [ ] Each project is limited to 120 requests per minute. Beyond that, the API returns `429` with `Retry-After`.

### FR-005: Create tickets through the API (P0)

As a connected project, I want to submit a ticket so that the owner sees it.

- [ ] A valid request returns `201` with the ticket's ID and number. Numbers count up within each project.
- [ ] Invalid input returns `422` and names each incorrect field.
- [ ] Repeating a request with the same `Idempotency-Key` returns the original ticket, not a duplicate.
- [ ] The ticket appears in the inbox on the next load or refocus of the page.

### FR-006: Ticket inbox (P0)

As an owner, I want all tickets in one list so that I know what needs attention.

- [ ] Shows tickets from all projects, newest first, with open tickets selected by default.
- [ ] Filters by project, status and priority, and searches by subject or requester email.
- [ ] Filters are stored in the URL, so a view can be bookmarked and the back button works.
- [ ] Opening a ticket shows its message, requester, project and any extra data sent with it.
- [ ] Status and priority can be changed in one action, with an undo option.
- [ ] Remains usable with 10,000 tickets, loading 50 at a time.

### FR-007: Feature switches (P0)

As an owner, I want to control features for every project from one screen so that I never deploy to change one.

- [ ] A feature is defined once, with a name, description and permanent key such as `invoice_export`.
- [ ] A grid shows features as rows and projects as columns.
- [ ] Each cell is **on**, **off** or **not added**. Features can be added to or removed from any project.
- [ ] A switch saves immediately. If saving fails, it returns to its previous position and explains why.
- [ ] Each feature can be marked browser-visible. The default is no.
- [ ] Deleting a feature lists the projects still using it and asks for confirmation.

### FR-008: Read features through the API (P0)

As a connected project, I want my current features so that my code shows the right things.

- [ ] Returns only this project's added features, as `key: true/false`.
- [ ] With an API key, returns only browser-visible features.
- [ ] Supports `ETag`, so an unchanged list returns `304` with no body.

### Later features

| ID | Feature | Done when | Priority |
|---|---|---|---|
| FR-009 | Read and update tickets by API | A project can list, open and change the status of its own tickets | P1 |
| FR-010 | Replies and internal notes | Owner replies are readable by API; notes never appear in the API | P1 |
| FR-011 | New-ticket email | The owner is emailed within 1 minute and can turn this off per project | P1 |
| FR-012 | Feature history | Each change shows who changed what, and when | P1 |
| FR-013 | API reference page | Each endpoint has a working `curl` and TypeScript example | P1 |
| FR-014 | Webhooks | Signed events are sent when a ticket changes, with retries | P2 |
| FR-015 | Attachments | Images and PDFs up to 10 MB can be added to a ticket | P2 |
| FR-016 | Team members | An owner can invite people to specific projects | P2 |
| FR-017 | Gradual rollout | A feature can be on for a percentage of users | P2 |

## 6. Experience and interface

The experience comes first: each screen is designed around the job someone came to do, and visual styling supports it.

### Principles

1. **Start with what needs attention.** Login opens the inbox, not a page of statistics.
2. **Never leave someone at a dead end.** Every empty or failed state offers the next step.
3. **Show the result at once.** Switches and status changes respond immediately and can be undone.
4. **Ask only when it matters.** Confirm only for permanent actions. Use undo for the rest.
5. **Use plain words.** The interface says "Features", not "flags", and "Replace secret", not "rotate credential".

### First-time journey

1. The owner signs up, confirms their email, and sees one action: **Create your first project**.
2. They enter a name and, if they like, a description.
3. The Connect screen shows the key, the secret, and a ready-to-run `curl` command containing both the live URL and secret.
4. The screen says **Waiting for your first request** and checks every 3 seconds.
5. When a request arrives, it changes to **Connected** and links to the new ticket.

### Screens

There are three main destinations: **Inbox**, **Projects** and **Features**. Account settings sit under the profile menu.

| Screen | Main job | Layout | Empty state | Error state |
|---|---|---|---|---|
| Inbox | Find and handle a ticket | List on the left, ticket on the right. On phones, the ticket opens full screen | No projects: create one. No tickets: send a test ticket. No matches: clear filters | Keep the list visible and offer retry |
| Projects | Open or add a project | Simple list: name, description, open tickets, last API request | Create your first project | Offer retry |
| Project | Connect and manage it | Tabs: Tickets, Features, Connect, Settings | Depends on the tab | Offer retry |
| Features | Compare and switch features | Grid with fixed feature names and scrolling projects. On phones, choose one project and see a list | Explain features with one example, then add one | Return the switch and say why |
| Sign-in pages | Get in | One centred form | Not applicable | Message beside the field, keeping what was typed |

Loading uses placeholders matching the final layout, shown only after 200 ms to avoid flicker.

### Design system

**Character:** calm, precise and quick. Mostly neutral, so the green "on" state is the clearest thing on screen.

**Fonts** (self-hosted through `next/font`)
- **Instrument Sans** for all interface text.
- **JetBrains Mono** only for things people copy: keys, secrets, feature keys and code.

| Text style | Size / line height | Weight |
|---|---|---|
| Page title | 24 / 32 px | 600 |
| Section title | 18 / 26 px | 600 |
| Body and inputs | 16 / 24 px | 400 |
| Lists and controls | 14 / 20 px | 500 |
| Supporting text | 13 / 18 px | 400 |

**Colours**

| Token | Light | Dark | Use |
|---|---|---|---|
| `ground` | `#F6F8F7` | `#101512` | Page background |
| `surface` | `#FFFFFF` | `#181F1B` | Panels, inputs |
| `ink` | `#16201B` | `#E8EEEA` | Main text |
| `muted` | `#56635C` | `#9AA8A0` | Supporting text |
| `line` | `#DCE3DF` | `#2B352F` | Decorative dividers |
| `control` | `#7B8981` | `#6C7B73` | Input and switch outlines |
| `accent` | `#0B6E4F` | `#4CC38A` | Main button, on state, focus |
| `on-accent` | `#FFFFFF` | `#08130D` | Text on accent |
| `warning` | `#8A5A00` | `#F5B544` | High priority, secret warning |
| `danger` | `#B42318` | `#F97066` | Urgent, errors, deletion |

**Layout:** 4 px spacing scale. Corners are 6 px on controls and 10 px on panels. Use dividers to separate content, and shadows only for menus and dialogs. Follow the system's light or dark setting.

**Motion:** 120 to 180 ms, only to explain a change. Turned off when the device asks for reduced motion.

**Accessibility:** meets WCAG 2.2 AA. Everything works by keyboard with visible focus. Touch targets are at least 44 px on phones. Status always has a text label, never colour alone.

## 7. API

Base URL: `https://<your-domain>/api/v1`. All bodies are JSON, and all times are UTC in ISO 8601 format.

| Method and path | Credential | Purpose | Priority |
|---|---|---|---|
| `POST /tickets` | Secret | Create a ticket | P0 |
| `GET /features` | Key or secret | Read features | P0 |
| `GET /tickets` | Secret | List tickets | P1 |
| `GET /tickets/{id}` | Secret | Open a ticket and its public replies | P1 |
| `PATCH /tickets/{id}` | Secret | Change status or priority | P1 |
| `POST /tickets/{id}/replies` | Secret | Add a requester's reply | P1 |

### POST /tickets

```bash
curl https://<your-domain>/api/v1/tickets \
  -H "Authorization: Bearer $SWITCHDESK_SECRET" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 7c1f0f5e-2b0a-4f43-9d0e-0a6c5a3c1b11" \
  -d '{
    "subject": "Invoice will not download",
    "message": "The button does nothing on my phone.",
    "priority": "high",
    "requester": { "id": "user_812", "name": "Asha", "email": "asha@example.com" },
    "metadata": { "page": "/invoices/1042" }
  }'
```

| Field | Rules |
|---|---|
| `subject` | Required, 3 to 200 characters |
| `message` | Required, 1 to 10,000 characters |
| `priority` | `low`, `normal` (default), `high`, `urgent` |
| `requester.email` | Required, valid email |
| `requester.id`, `requester.name` | Optional, up to 200 characters |
| `metadata` | Optional JSON object, up to 8 KB |

Response `201`, or `200` for a repeated `Idempotency-Key`:

```json
{
  "id": "0b9c8a52-6f0e-4b53-9a57-3f1f7f0f2c11",
  "number": 42,
  "status": "open",
  "priority": "high",
  "subject": "Invoice will not download",
  "created_at": "2026-12-15T09:30:00Z"
}
```

### GET /features

```json
{ "features": { "invoice_export": true, "dark_mode": false } }
```

### GET /tickets (P1)

Accepts `status`, `requester_id`, `limit` (default 50, maximum 100) and `cursor`.

```json
{ "tickets": [], "next_cursor": null }
```

### Errors

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Check the highlighted fields.",
    "fields": { "requester.email": "Enter a valid email address." }
  }
}
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `invalid_json` | The body is not valid JSON |
| 401 | `unauthorized` | The credential is missing or no longer valid |
| 403 | `secret_required` | This action needs the secret |
| 404 | `not_found` | It does not exist in this project |
| 413 | `too_large` | The body is over 64 KB |
| 422 | `invalid_request` | One or more fields are wrong |
| 429 | `rate_limited` | Wait for the time in `Retry-After` |
| 500 | `internal_error` | Switchdesk failed; safe to retry with the same `Idempotency-Key` |

### Using features in a project

```ts
let features: Record<string, boolean> = {}
let checkedAt = 0

export async function isOn(key: string) {
  if (Date.now() - checkedAt > 30_000) {
    checkedAt = Date.now()
    try {
      const res = await fetch(`${process.env.SWITCHDESK_URL}/api/v1/features`, {
        headers: { Authorization: `Bearer ${process.env.SWITCHDESK_SECRET}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(2000),
      })
      if (res.ok) features = (await res.json()).features
    } catch {}
  }
  return features[key] ?? false
}
```

If Switchdesk is unreachable, the project keeps its last known values. A feature it has never loaded is off. Projects must check important features on their server too, since hiding a button does not block the action behind it.

## 8. Architecture

One Next.js app contains both the dashboard and the API. There is no separate backend.

- **Dashboard:** browser → Next.js → Supabase, using the signed-in owner's session. Row Level Security (RLS) limits results to that owner.
- **Public API:** connected project → Next.js route → credential check → Supabase, using the server-only Supabase secret key. That key **bypasses RLS**, so every query must also filter by the project found from the credential.

| Part | Choice |
|---|---|
| App | Next.js (App Router), TypeScript |
| Database and sign-in | Supabase Postgres and Supabase Auth, with `@supabase/ssr` |
| Interface | Tailwind CSS, shadcn/ui |
| Validation | Zod |
| Package manager | Bun |
| Hosting | Vercel |
| Email | Custom SMTP connected to Supabase |

**Custom SMTP is required before launch.** Supabase's built-in email service is heavily rate-limited and meant for trying things out, so confirmation and reset emails would be unreliable.

## 9. Data model

Account records live in Supabase's `auth.users`.

| Table | Fields |
|---|---|
| `projects` | `id` uuid PK, `owner_id` uuid → `auth.users`, `name` text, `description` text null, `api_key` text unique, `last_ticket_number` int default 0, `created_at` timestamptz |
| `api_secrets` | `id` uuid PK, `project_id` uuid → `projects`, `secret_hash` text unique, `last_four` text, `expires_at` timestamptz null, `last_used_at` timestamptz null, `created_at` timestamptz |
| `tickets` | `id` uuid PK, `project_id` uuid → `projects`, `number` int, `subject` text, `message` text, `status` text, `priority` text, `requester_id` text null, `requester_name` text null, `requester_email` text, `metadata` jsonb default `{}`, `idempotency_key` text null, `created_at` timestamptz, `updated_at` timestamptz |
| `features` | `id` uuid PK, `owner_id` uuid → `auth.users`, `key` text, `name` text, `description` text null, `browser_visible` boolean default false, `created_at` timestamptz |
| `project_features` | `project_id` uuid, `feature_id` uuid, `owner_id` uuid, `enabled` boolean default false, `updated_at` timestamptz; PK (`project_id`, `feature_id`) |
| `api_usage` | `project_id` uuid, `minute` timestamptz, `requests` int; PK (`project_id`, `minute`) |
| `ticket_replies` (P1) | `id` uuid PK, `ticket_id` uuid → `tickets`, `author` text (`owner` or `requester`), `internal` boolean, `body` text, `created_at` timestamptz |

**Rules the database enforces**
- Ticket `status` is `open`, `in_progress`, `resolved` or `closed`.
- Unique: (`project_id`, `number`), (`project_id`, `idempotency_key`) and (`owner_id`, `key`) on `features`.
- `project_features` uses composite foreign keys, (`project_id`, `owner_id`) and (`feature_id`, `owner_id`), so a feature can never be linked to someone else's project.
- Deleting a project or feature deletes its dependent rows.
- A trigger assigns ticket numbers by incrementing `projects.last_ticket_number` in the same transaction. Gaps are acceptable; duplicates are not.
- RLS is enabled on every table. `api_secrets` and `api_usage` have no browser access.

**Indexes:** `tickets (project_id, status, created_at desc)` and `projects (owner_id)`.

## 10. Quality requirements

| Area | Requirement |
|---|---|
| Speed | API responds within 300 ms at the 95th percentile. Inbox is usable within 2 seconds on 4G |
| Initial scale | 50 projects, 100,000 tickets, 50 requests per second |
| Security | HTTPS only. Secrets and message contents never appear in logs. Ticket text is always shown as plain text |
| Privacy | Deleting a project permanently deletes its tickets and requester details |
| Availability | 99.9% monthly target |
| Backups | Daily. Confirm that the chosen Supabase plan includes them before launch |

### Edge cases

| Situation | Behaviour |
|---|---|
| The secret is lost | It cannot be recovered; the owner replaces it |
| The secret is leaked | Replacing it with "stop now" blocks the next request |
| A feature is removed from a project | Its key disappears from the response, so the project treats it as off |
| Two tabs change the same switch | The last change wins; the other tab updates on refocus |
| A ticket contains HTML or a script | It is displayed as text and never run |
| The same `Idempotency-Key` is sent twice at once | The database constraint allows one ticket; both requests receive it |
| The session expires while working | The owner logs in and returns to the same page |

## 11. Testing

- **Isolation (blocks release):** project A cannot read or change project B's data through the API, and owner A cannot do so through Supabase.
- **Credentials:** missing, wrong, replaced, expired and wrong-type credentials all return the specified error.
- **Tickets:** 50 simultaneous requests create 50 unique numbers. Two with the same `Idempotency-Key` create one ticket.
- **Features:** on, off, not added and browser-visible each return the right result.
- **Main journey, in a browser:** sign up → create project → send ticket → see it → switch a feature → read the new value.
- **Accessibility:** complete the main journey by keyboard only, in light and dark themes.

## 12. Implementation notes for AI

### Build order

Each step should work before the next begins.

1. Next.js app, design tokens, fonts and the main layout.
2. Database migrations, RLS rules and isolation tests.
3. Sign-in pages and session handling.
4. Projects, credentials and the Connect screen.
5. API authorization, rate limiting and `POST /tickets`.
6. Inbox and ticket view.
7. Features grid and `GET /features`.
8. SMTP, deployment, and the main journey tested on the live URL.

**Launch means steps 1 to 8 are complete.** P1 starts after one real project is connected.

### Structure

```text
src/
  app/
    (auth)/            login, signup, forgot and reset password
    (dashboard)/       inbox, projects, features, account
    api/v1/            tickets, features
  components/          shared interface components
  lib/
    api-auth.ts        credential check used by every API route
    supabase/          browser, server and admin clients
  proxy.ts             session refresh and login redirect
supabase/migrations/
```

### Environment variables

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=          # server only
NEXT_PUBLIC_SITE_URL=
```

### Important details

- Exclude `/api/v1` from the login redirect in `proxy.ts`. Otherwise API callers receive the login page.
- Verify the owner with Supabase's `getClaims()`. Do not trust the user returned by `getSession()` on the server.
- Create a new Supabase server client for each request. Never share one between requests.
- Import the admin client only from server code, protected with the `server-only` package.
- Hash secrets with SHA-256. This is suitable because they are long and random; slow password hashing would only delay each request.
- Count requests with one atomic Postgres function, and remove old `api_usage` rows daily. Block browser roles from calling the function.
- Allow cross-origin browser requests only on `GET /features`. Leave them disabled for tickets so that a secret used in browser code fails during development.
- Send `Cache-Control: private, no-cache` and `Vary: Authorization` with features, so one project's response is never served to another.

### Avoid

- A separate backend, a monorepo tool, or Redis. This scale does not need them.
- An ORM alongside the Supabase client. Use SQL migrations and generated types.
- Dashboard statistics or charts with no decision attached to them.
