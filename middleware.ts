import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// ── Public routes (no auth required) ──────────────────────────
const PUBLIC = ['/', '/login', '/register', '/verify-email', '/terms', '/privacy'];

// ── Admin-only route prefixes ─────────────────────────────────
const ADMIN_ONLY = ['/admin'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Let public routes through without any token check
  if (PUBLIC.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next();
  }

  // Allow Next.js internals and static files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/v1') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // Gate only: the real validation happens server-side in Laravel
  const token = request.cookies.get('dimbacast-token')?.value;
  if (!token) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = request.cookies.get('dimbacast-role')?.value;
  if (ADMIN_ONLY.some(p => pathname.startsWith(p)) && !role?.includes('admin')) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
