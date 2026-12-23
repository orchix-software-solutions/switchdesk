import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  token_hash: z.string().min(1).max(512),
  type: z.enum(["email", "signup", "recovery"]),
});

export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const parsed = schema.safeParse(params);
  const recovery = params.type === "recovery";
  const expired = new URL(`/auth/link-expired?type=${recovery ? "recovery" : "email"}`, request.url);
  if (!parsed.success) return NextResponse.redirect(expired);

  try {
    const { error } = await (await createClient()).auth.verifyOtp(parsed.data);
    if (error) return NextResponse.redirect(expired);
  } catch {
    return NextResponse.redirect(expired);
  }
  return NextResponse.redirect(new URL(recovery ? "/reset-password" : "/projects", request.url));
}
