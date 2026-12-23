import { z } from "zod";
import { apiError, authenticate } from "@/lib/api-auth";
import { readFile, storeAttachment } from "@/lib/attachments";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_ATTACHMENT_BYTES } from "@/lib/utils";

const MULTIPART_OVERHEAD = 64 * 1024;
const TOO_LARGE = "Files must be 4 MB or smaller.";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request, { secretOnly: true });
  if (auth instanceof Response) return auth;

  // Check the declared size before reading anything, so a huge upload is refused cheaply.
  const declared = Number(request.headers.get("content-length"));
  if (!declared || declared > MAX_ATTACHMENT_BYTES + MULTIPART_OVERHEAD) return apiError("too_large", { message: TOO_LARGE });

  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return apiError("not_found");

  try {
    const admin = createAdminClient();
    const { data: ticket, error } = await admin
      .from("tickets")
      .select("id")
      .eq("id", id.data)
      .eq("project_id", auth.projectId)
      .maybeSingle();
    if (error) throw error;
    if (!ticket) return apiError("not_found");

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return apiError("invalid_request", { fields: { file: 'Send multipart/form-data with the file in a field named "file".' } });
    }
    const file = form.get("file");
    if (!(file instanceof File)) {
      return apiError("invalid_request", { fields: { file: 'Send multipart/form-data with the file in a field named "file".' } });
    }
    const ready = await readFile(file);
    if (!ready.ok) {
      return ready.error.endsWith("over 4 MB.")
        ? apiError("too_large", { message: TOO_LARGE })
        : apiError("invalid_request", { fields: { file: ready.error } });
    }

    const stored = await storeAttachment(ready.file, { projectId: auth.projectId, ticketId: ticket.id });
    return Response.json(
      { id: stored.id, name: stored.name, content_type: stored.content_type, size: stored.size, created_at: stored.created_at },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Attachment upload failed", (error as { code?: string; name?: string } | null)?.code ?? "unknown");
    return apiError("internal_error");
  }
}
