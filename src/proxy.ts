import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  SESSION_COOKIE_NAME,
  verifyToken,
} from '@/server/auth/session';

const CRM_ROUTE_PREFIXES = [
  '/dashboard',
  '/leads',
  '/customers',
  '/deals',
  '/pipelines',
  '/tasks',
  '/employees',
  '/reports',
  '/notifications',
  '/settings',
];

const AUTH_REDIRECT_IF_SIGNED_IN = ['/login', '/signup', '/forgot-password'];

export async function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;

  const isCrmRoute = CRM_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isCrmRoute && !token) {
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  if (AUTH_REDIRECT_IF_SIGNED_IN.includes(pathname)) {
    const reason = searchParams.get('reason');
    if (
      pathname === '/login' &&
      (reason === 'session_expired' || reason === 'session_revoked')
    ) {
      const res = NextResponse.next();
      if (token) {
        clearSessionCookie(res);
      }
      return res;
    }

    if (token) {
      const payload = await verifyToken(token);
      if (payload) {
        const dashboardUrl = new URL('/dashboard', req.url);
        return NextResponse.redirect(dashboardUrl);
      }
      const res = NextResponse.next();
      clearSessionCookie(res);
      return res;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/leads/:path*',
    '/customers/:path*',
    '/deals/:path*',
    '/pipelines/:path*',
    '/tasks/:path*',
    '/employees/:path*',
    '/reports/:path*',
    '/notifications/:path*',
    '/settings/:path*',
    '/login',
    '/signup',
    '/forgot-password',
  ],
};
