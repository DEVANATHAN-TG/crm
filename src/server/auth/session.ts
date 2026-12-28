import { jwtVerify, SignJWT } from "jose";
import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "crm_session";

export interface SessionPayload {
  employeeId: string;
  workspaceId: string;
  sessionVersion: number;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not defined");
  }
  return new TextEncoder().encode(secret);
}

function parseExpiresInSeconds(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) {
    return 60 * 60 * 24 * 7; // Default 7 days
  }

  const value = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 60 * 60;
    case "d":
      return value * 60 * 60 * 24;
    default:
      return 60 * 60 * 24 * 7;
  }
}

export async function signToken(payload: SessionPayload): Promise<string> {
  const expiresIn = process.env.JWT_EXPIRES_IN ?? "7d";
  return new SignJWT({
    employeeId: payload.employeeId,
    workspaceId: payload.workspaceId,
    sessionVersion: payload.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getJwtSecret());
}

export interface VerifyTokenResult {
  payload: SessionPayload | null;
  expired: boolean;
}

export async function verifyTokenDetailed(
  token: string
): Promise<VerifyTokenResult> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.employeeId !== "string" ||
      typeof payload.workspaceId !== "string" ||
      typeof payload.sessionVersion !== "number"
    ) {
      return { payload: null, expired: false };
    }

    return {
      payload: {
        employeeId: payload.employeeId,
        workspaceId: payload.workspaceId,
        sessionVersion: payload.sessionVersion,
      },
      expired: false,
    };
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    return {
      payload: null,
      expired: code === "ERR_JWT_EXPIRED",
    };
  }
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  const { payload } = await verifyTokenDetailed(token);
  return payload;
}

export function setSessionCookie(res: NextResponse, token: string): void {
  const expiresIn = process.env.JWT_EXPIRES_IN ?? "7d";
  const maxAge = parseExpiresInSeconds(expiresIn);

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
