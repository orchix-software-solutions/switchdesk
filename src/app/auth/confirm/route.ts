import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const type = z.enum(["email", "signup", "recovery"]);
// Supabase's default emails come back with a code; our own templates link here with a token_hash.
const schema = z.union([
  z.object({ type, code: z.string().min(1).max(512) }),
  z.object({ type, token_hash: z.string().min(1).max(512) }),
]);

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const parsed = schema.safeParse(params);
  const recovery = params.type === "recovery";
  const expired = new URL(`/auth/link-expired?type=${recovery ? "recovery" : "email"}`, request.url);
  if (!parsed.success) return NextResponse.redirect(expired);

  try {
    const { auth } = await createClient();
    const { error } = "code" in parsed.data ? await auth.exchangeCodeForSession(parsed.data.code) : await auth.verifyOtp(parsed.data);
    if (error) return NextResponse.redirect(expired);
  } catch {
    return NextResponse.redirect(expired);
  }
  return NextResponse.redirect(new URL(recovery ? "/reset-password" : "/projects", request.url));
}
