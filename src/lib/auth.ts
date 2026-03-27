'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

const PASSWORD = 'luby2026'
const COOKIE_NAME = 'luby-fpa-auth'
const COOKIE_VALUE = 'authenticated-luby-2026'

export async function login(formData: FormData): Promise<{ error?: string }> {
  const password = formData.get('password') as string

  if (password !== PASSWORD) {
    return { error: 'Senha incorreta' }
  }

  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, COOKIE_VALUE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })

  redirect('/dashboard')
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
  redirect('/login')
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies()
  return cookieStore.get(COOKIE_NAME)?.value === COOKIE_VALUE
}
