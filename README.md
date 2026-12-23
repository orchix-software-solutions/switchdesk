# Switchdesk

One dashboard and one public API for running several projects. Each connected project sends its support tickets to a shared inbox, and you switch its features on or off without deploying.

**Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres, auth, storage), Resend for email, Bun.

## Features

- **Shared inbox:** tickets from every project in one list, with filters, search, status, priority, replies and internal notes.
- **Feature switches:** a grid of features and projects. Each feature is on, off or not added per project, and a history shows every change.
- **Project logos:** upload one per project, or its initials show instead.
- **Public API:** create tickets, attach files and read features, with per-project credentials.
- **Email (optional):** new-ticket alerts, confirmations, replies and resolved/closed notices.
- **Isolation:** each account sees only its own projects, and each credential reaches only its own project.

## Quick start

You need [Bun](https://bun.sh) and a Supabase project.

```bash
git clone https://github.com/orchix-software-solutions/switchdesk.git
cd switchdesk
bun install
cp .env.example .env.local   # then fill in the values below
bunx supabase link --project-ref <ref>
bunx supabase db push        # applies supabase/migrations
bun run dev
```

Public sign-up is closed. Add your account in the Supabase dashboard under Authentication > Users, with auto-confirm on. Then open http://localhost:3000, log in and create a project. Its Connect tab shows the credentials and a ready-to-run `curl` command.

You can also apply the migrations by running the files in `supabase/migrations` in order in the Supabase SQL editor.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable key, safe in the browser |
| `SUPABASE_SECRET_KEY` | Yes | Supabase secret key. Server only, never expose it |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public URL of this app, used in emails and API examples |
| `RESEND_API_KEY` | No | Resend API key. Leave it out to send no ticket emails |
| `EMAIL_FROM` | No | Sender address on a domain verified in Resend. Needed with `RESEND_API_KEY` |

Remove the two email placeholders from `.env.local` if you are not using Resend.

## API

The base URL is `<site>/api/v1`. Send a credential with every request as `Authorization: Bearer <key or secret>`.

| Credential | Use it in | Can do |
| --- | --- | --- |
| `sd_key_…` | Browser or mobile code | Read browser-visible features |
| `sd_secret_…` | Your server only | Create tickets, attach files, read all features |

| Endpoint | Credential | Purpose |
| --- | --- | --- |
| `POST /tickets` | Secret | Create a ticket. Supports `Idempotency-Key` |
| `POST /tickets/{id}/attachments` | Secret | Attach one image or PDF, up to 4 MB |
| `GET /features` | Key or secret | Read this project's features. Supports `ETag` |

Create a ticket:

```bash
curl http://localhost:3000/api/v1/tickets \
  -H "Authorization: Bearer $SWITCHDESK_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "subject": "Invoice will not download",
    "message": "The button does nothing on my phone.",
    "priority": "high",
    "requester": { "name": "Asha", "email": "asha@example.com" }
  }'
```

Read features:

```bash
curl http://localhost:3000/api/v1/features \
  -H "Authorization: Bearer $SWITCHDESK_SECRET"
# { "features": { "invoice_export": true, "dark_mode": false } }
```

Each project can make 120 requests per minute. Beyond that the API returns `429` with `Retry-After`. The full reference, including field rules and error codes, is on the dashboard's `/docs` page.

## Project structure

```
src/app/(auth)        Login and password reset
src/app/(dashboard)   Inbox, projects, features, docs and account
src/app/api/v1        Public API
src/components        Interface components
src/lib               API auth, credentials, attachments, email, Supabase clients
supabase              Migrations, auth config, email templates, database tests
scripts               Database and API integration tests
```

[PRD.md](PRD.md) covers the product requirements and design decisions.

## Tests

| Command | Checks |
| --- | --- |
| `bun run type-check` | Types |
| `bun run lint` | Lint rules |
| `bun run test` | Unit and route tests. No network or database needed |
| `bun run test:db` | Isolation, concurrency and idempotency on a throwaway local Postgres 17 |
| `bun scripts/api-integration.ts` | The public API against a running app and a real Supabase project |

- `test:db` uses Homebrew's `postgresql@17` by default. Set `PG_BIN` for another install. `TEST_DB_PORT` and `TEST_DB_DIR` are optional.
- `api-integration.ts` needs `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `API_BASE_URL`. It creates test data in that Supabase project.

## Deployment (Vercel)

1. Apply the migrations to the production database.
2. Import the repo in Vercel with the Next.js preset.
3. Add the environment variables for Production, with `NEXT_PUBLIC_SITE_URL` set to the live URL.
4. In Supabase Auth, set the site URL, the redirect URL (`<site>/**`), sign-ups turned off, a minimum password length of 10, and email confirmations. `supabase/config.jsonc` holds these settings for this project: update its URLs, then run `bunx supabase config push`.
5. Configure custom SMTP in Supabase. The built-in email service is rate-limited and not meant for production. You can then paste in the emails from `supabase/templates`, which work in any browser.
6. Set `regions` in `vercel.json` to the Vercel region nearest your Supabase database. It is `bom1` (Mumbai) here; a distant region makes every page slow.
7. Deploy, then test on the live URL: log in, create a project, send the `curl` ticket and find it in the inbox.
