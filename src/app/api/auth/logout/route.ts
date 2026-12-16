import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/server/auth/session";
import { ok } from "@/server/utils/apiResponse";

export async function POST(): Promise<NextResponse> {
  const response = ok({ loggedOut: true });
  clearSessionCookie(response);
  return response;
}
