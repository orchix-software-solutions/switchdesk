/** A prompt that lets an AI assistant connect a project. It names the secret's variable and never takes the secret itself. */
export function aiInstructions(projectName: string, baseUrl: string) {
  return `Connect my project "${projectName}" to Switchdesk, which gives it a support inbox and feature switches.

If you can see my code, read it first and follow its framework, style and existing helpers. If you cannot, ask me which framework I use before writing code.

## Setup
Add these server-only environment variables. Never put the secret in browser code, logs or git, and do not ask me to paste it into this chat.
SWITCHDESK_URL=${baseUrl}
SWITCHDESK_SECRET=<I will add this myself>

Send this header with every request: Authorization: Bearer <SWITCHDESK_SECRET>

## 1. Support tickets
POST ${baseUrl}/api/v1/tickets with a JSON body:
- subject: required, 3 to 200 characters
- message: required, 1 to 10,000 characters
- priority: low, normal (default), high or urgent
- requester.email: required, a valid email
- requester.id and requester.name: optional, up to 200 characters
- metadata: optional JSON object, up to 8 KB, such as the page the user was on

Send an Idempotency-Key header with a UUID made once per form submission, and reuse it on retries so there are no duplicates.
Returns 201 with { id, number, status, priority, subject, created_at }, or 200 if that key was already used.

Optional file: POST ${baseUrl}/api/v1/tickets/{id}/attachments as multipart/form-data, one file in a field named "file". PNG, JPEG, GIF, WebP or PDF. Keep files under 4 MB.

Build a "Help & Support" form that posts to my own server, which validates the input and then calls Switchdesk. If users are signed in, take the requester from the session, not from the form. If the form is public, rate-limit it.

## 2. Feature switches
GET ${baseUrl}/api/v1/features returns { "features": { "invoice_export": true, "dark_mode": false } }.
Write a server helper isOn(key) that caches the result for 30 seconds, times out after 2 seconds, keeps the last known values if Switchdesk is unreachable, and treats an unknown feature as off. Check features on the server too, not only by hiding buttons.

## Errors
Every error looks like { "error": { "code", "message", "fields"? } }.
401: wrong or missing secret. 403: the API key was used instead of the secret. 404: not found. 413: too large. 422: invalid fields, listed in error.fields. 429: wait for the seconds in Retry-After (limit: 120 requests a minute). 500: retry with the same Idempotency-Key.
Show users a short, friendly message and log the details on the server without the secret.

When you finish, list the files you changed and tell me how to send a test ticket.`;
}
