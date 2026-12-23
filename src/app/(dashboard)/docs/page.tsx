import { siteUrl } from "../projects/queries";

export const metadata = { title: "Docs" };

const SECTIONS = [
  ["credentials", "Credentials"],
  ["create-ticket", "Create a ticket"],
  ["attachments", "Attach files"],
  ["emails", "Emails"],
  ["read-features", "Read features"],
  ["use-features", "Use features in your code"],
  ["errors", "Errors"],
  ["limits", "Limits"],
] as const;

const ERRORS = [
  ["400", "invalid_json", "The body is not valid JSON."],
  ["401", "unauthorized", "The key or secret is missing or no longer valid."],
  ["403", "secret_required", "This action needs the secret, not the key."],
  ["404", "not_found", "It does not exist in this project."],
  ["413", "too_large", "The body is over 64 KB."],
  ["422", "invalid_request", "One or more fields are wrong. See error.fields."],
  ["429", "rate_limited", "Too many requests. Wait for the seconds in Retry-After."],
  ["500", "internal_error", "Switchdesk failed. Safe to retry with the same Idempotency-Key."],
] as const;

const TICKET_FIELDS = [
  ["subject", "Required, 3 to 200 characters"],
  ["message", "Required, 1 to 10,000 characters"],
  ["priority", "low, normal (default), high or urgent"],
  ["requester.email", "Required, a valid email"],
  ["requester.id, requester.name", "Optional, up to 200 characters"],
  ["metadata", "Optional JSON object, up to 8 KB"],
] as const;

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-panel border border-line bg-surface p-4 font-mono text-support leading-relaxed text-ink">
      <code>{children.trim()}</code>
    </pre>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-6 gap-3">
      <h2 className="text-section text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <table className="w-full border-collapse text-left text-support">
        <thead>
          <tr className="border-b border-line">
            {head.map((h) => (
              <th key={h} scope="col" className="p-3 text-label">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join()} className="border-b border-line last:border-0">
              {row.map((cell, i) => (
                <td key={i} className={i === 0 ? "p-3 font-mono text-ink" : "p-3 text-muted"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const C = ({ children }: { children: React.ReactNode }) => <code className="font-mono text-ink">{children}</code>;

export default function Page() {
  const base = `${siteUrl()}/api/v1`;
  return (
    <div className="grid max-w-3xl gap-10 text-body text-muted">
      <header className="grid gap-2">
        <h1 className="text-page-title text-ink">API documentation</h1>
        <p>
          Connect a project to Switchdesk to send support tickets to your inbox and read its features. All requests go to{" "}
          <C>{base}</C>, all bodies are JSON and all times are UTC.
        </p>
        <nav aria-label="On this page" className="flex flex-wrap gap-x-4 gap-y-1 text-support">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="text-accent underline underline-offset-4">
              {label}
            </a>
          ))}
        </nav>
      </header>

      <Section id="credentials" title="Credentials">
        <p>
          Each project has an API key and an API secret, shown on its Connect tab. Send one in every request as{" "}
          <C>Authorization: Bearer &lt;key or secret&gt;</C>.
        </p>
        <Table
          head={["Credential", "Where to use it", "Can do"]}
          rows={[
            ["sd_key_…", "Browser or mobile code", "Read browser-visible features"],
            ["sd_secret_…", "Your server only", "Create tickets, read all features"],
          ]}
        />
        <p>
          Keep the secret out of browser code and out of git. Store it as an environment variable such as <C>SWITCHDESK_SECRET</C>.
          If it leaks, replace it from the Connect tab.
        </p>
      </Section>

      <Section id="create-ticket" title="Create a ticket">
        <p>
          <C>POST /tickets</C> with the secret. The ticket appears in your inbox straight away.
        </p>
        <Code>{`
curl ${base}/tickets \\
  -H "Authorization: Bearer $SWITCHDESK_SECRET" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: 7c1f0f5e-2b0a-4f43-9d0e-0a6c5a3c1b11" \\
  -d '{
    "subject": "Invoice will not download",
    "message": "The button does nothing on my phone.",
    "priority": "high",
    "requester": { "id": "user_812", "name": "Asha", "email": "asha@example.com" },
    "metadata": { "page": "/invoices/1042" }
  }'`}</Code>
        <Table head={["Field", "Rules"]} rows={TICKET_FIELDS} />
        <p>
          Returns <C>201</C> with the new ticket. <C>Idempotency-Key</C> is optional (up to 255 characters): send the same key when
          retrying and you get the original ticket back with <C>200</C> instead of a duplicate.
        </p>
        <Code>{`
{
  "id": "0b9c8a52-6f0e-4b53-9a57-3f1f7f0f2c11",
  "number": 42,
  "status": "open",
  "priority": "high",
  "subject": "Invoice will not download",
  "created_at": "2026-12-15T09:30:00Z"
}`}</Code>
      </Section>

      <Section id="attachments" title="Attach files">
        <p>
          <C>POST /tickets/&#123;id&#125;/attachments</C> with the secret, using the ticket id returned when you created it. Send one
          file per request as multipart form data in a field named <C>file</C>. PNG, JPEG, GIF, WebP and PDF up to 10 MB are
          accepted; the type is checked from the file itself, not its name.
        </p>
        <Code>{`
curl ${base}/tickets/TICKET_ID/attachments \
  -H "Authorization: Bearer $SWITCHDESK_SECRET" \
  -F "file=@screenshot.png"`}</Code>
        <Code>{`
{
  "id": "5d2c0e4a-91b3-4c47-8f0e-6a1b2c3d4e5f",
  "name": "screenshot.png",
  "content_type": "image/png",
  "size": 48213,
  "created_at": "2026-12-18T09:31:02Z"
}`}</Code>
        <p>
          Returns <C>201</C>. A ticket from another project returns <C>404</C>, a file over 10 MB returns <C>413</C>, and any
          other file type returns <C>422</C>.
        </p>
      </Section>

      <Section id="emails" title="Emails">
        <p>Once email is set up, Switchdesk sends these for you. Your project does not need to send anything.</p>
        <Table
          head={["When", "Who gets it"]}
          rows={[
            ["A ticket is created", "The requester gets a confirmation. You get an alert, unless turned off in the project's Settings"],
            ["You reply", "The requester gets your reply and its files. Internal notes are never emailed"],
            ["You resolve or close it", "The requester is told"],
          ]}
        />
        <p>Requesters can reply to these emails; their answers arrive in your own mailbox.</p>
      </Section>

      <Section id="read-features" title="Read features">
        <p>
          <C>GET /features</C> with the key or the secret. Returns only the features added to this project, as on or off. With the
          key, only features marked browser-visible are included.
        </p>
        <Code>{`
curl ${base}/features \\
  -H "Authorization: Bearer $SWITCHDESK_SECRET"`}</Code>
        <Code>{`{ "features": { "invoice_export": true, "dark_mode": false } }`}</Code>
        <p>
          Responses carry an <C>ETag</C>. Send it back as <C>If-None-Match</C> and an unchanged list returns <C>304</C> with no body.
        </p>
      </Section>

      <Section id="use-features" title="Use features in your code">
        <p>Check features on your server, refreshing at most every 30 seconds:</p>
        <Code>{`
let features: Record<string, boolean> = {};
let checkedAt = 0;

export async function isOn(key: string) {
  if (Date.now() - checkedAt > 30_000) {
    checkedAt = Date.now();
    try {
      const res = await fetch(\`\${process.env.SWITCHDESK_URL}/api/v1/features\`, {
        headers: { Authorization: \`Bearer \${process.env.SWITCHDESK_SECRET}\` },
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) features = (await res.json()).features;
    } catch {}
  }
  return features[key] ?? false;
}

// if (await isOn("invoice_export")) { ... }`}</Code>
        <p>
          If Switchdesk cannot be reached, your project keeps the last values it loaded, and a feature it has never loaded counts as
          off. Hiding a button in the browser does not block the action behind it, so check important features on your server too.
        </p>
      </Section>

      <Section id="errors" title="Errors">
        <p>Errors share one shape. For 422, fields lists what to fix.</p>
        <Code>{`
{
  "error": {
    "code": "invalid_request",
    "message": "Check the highlighted fields.",
    "fields": { "requester.email": "Enter a valid email address." }
  }
}`}</Code>
        <Table head={["Status", "Code", "Meaning"]} rows={ERRORS} />
      </Section>

      <Section id="limits" title="Limits">
        <ul className="grid list-disc gap-1 pl-5">
          <li>120 requests per minute per project. Beyond that you get 429 with Retry-After.</li>
          <li>Request bodies up to 64 KB.</li>
        </ul>
      </Section>
    </div>
  );
}
