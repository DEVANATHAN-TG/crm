import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = 'crm_session';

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

const AUTH_REDIRECT_IF_SIGNED_IN = ['/login', '/signup'];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSessionCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  const isCrmRoute = CRM_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isCrmRoute && !hasSessionCookie) {
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  if (AUTH_REDIRECT_IF_SIGNED_IN.includes(pathname) && hasSessionCookie) {
    const dashboardUrl = new URL('/dashboard', req.url);
    return NextResponse.redirect(dashboardUrl);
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
  ],
};
