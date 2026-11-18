import { NextRequest, NextResponse } from 'next/server'
import { configured, database } from '../../../lib/db'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  if (code && configured) {
    const db = await database()
    const { error } = await db.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL('/?password=1', request.url))
  }
  return NextResponse.redirect(new URL('/?error=login', request.url))
}
