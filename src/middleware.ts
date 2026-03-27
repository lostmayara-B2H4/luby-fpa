import { NextRequest, NextResponse } from 'next/server'

const COOKIE_NAME = 'luby-fpa-auth'
const COOKIE_VALUE = 'authenticated-luby-2026'

const protectedPaths = ['/dashboard', '/import', '/depara', '/depara-dt', '/colaboradores', '/rateios', '/audit', '/custos', '/provisionamentos', '/plano-contas', '/permissoes']

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isProtected = protectedPaths.some(p => pathname.startsWith(p))

  if (!isProtected) return NextResponse.next()

  const authCookie = request.cookies.get(COOKIE_NAME)

  if (authCookie?.value !== COOKIE_VALUE) {
    const loginUrl = new URL('/login', request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*', '/import/:path*', '/depara/:path*', '/depara-dt/:path*', '/colaboradores/:path*', '/rateios/:path*', '/audit/:path*', '/custos/:path*', '/provisionamentos/:path*', '/plano-contas/:path*', '/permissoes/:path*'],
}
