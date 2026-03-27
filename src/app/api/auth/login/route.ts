import { NextResponse } from 'next/server'

const PASSWORD = 'luby2026'
const COOKIE_NAME = 'luby-fpa-auth'
const COOKIE_VALUE = 'authenticated-luby-2026'

export async function POST(request: Request) {
  const body = await request.json()
  const { password } = body

  if (password !== PASSWORD) {
    return NextResponse.json({ error: 'Senha incorreta' }, { status: 401 })
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(COOKIE_NAME, COOKIE_VALUE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  })

  return response
}
