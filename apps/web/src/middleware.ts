import { NextRequest, NextResponse } from 'next/server';
import { isAppSubscriptionExpired } from '@caution/types';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always allow static assets required to render the suspension screen
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/images/') ||
    pathname === '/logo.png' ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt'
  ) {
    return NextResponse.next();
  }

  if (isAppSubscriptionExpired()) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'App subscription expired. Service temporarily suspended.' },
        { status: 503 }
      );
    }

    if (pathname !== '/subscription-expired') {
      const url = req.nextUrl.clone();
      url.pathname = '/subscription-expired';
      url.search = '';
      return NextResponse.rewrite(url);
    }

    return NextResponse.next();
  }

  if (pathname === '/subscription-expired') {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
