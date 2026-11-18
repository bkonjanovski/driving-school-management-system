'use server'

import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { database, configured } from '../lib/db'

const destinations = { candidates: 'кандидати', instructors: 'инструктори', vehicles: 'возила', lessons: 'обука' } as const
const read = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export async function signIn(form: FormData) {
  if (!configured) redirect('/')
  const db = await database()
  const { error } = await db.auth.signInWithPassword({ email: read(form, 'email'), password: String(form.get('password') ?? '') })
  redirect(error ? '/?error=login' : '/')
}

export async function recover(form: FormData) {
  if (!configured) redirect('/')
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? (await headers()).get('origin')
  if (!origin) redirect('/?recover=1&error=login')
  const db = await database()
  await db.auth.resetPasswordForEmail(read(form, 'email'), { redirectTo: new URL('/auth/recover', origin).toString() })
  redirect('/?recover=sent')
}

export async function changePassword(form: FormData) {
  if (!configured) redirect('/')
  const password = String(form.get('password') ?? '')
  if (password.length < 12) redirect('/?password=1&error=password')
  const db = await database()
  const { error } = await db.auth.updateUser({ password })
  redirect(error ? '/?password=1&error=password' : '/')
}

export async function signOut() {
  if (configured) {
    const db = await database()
    await db.auth.signOut({ scope: 'local' })
  }
  redirect('/')
}

export async function save(form: FormData) {
  const table = read(form, 'table')
  if (!configured || !Object.hasOwn(destinations, table)) redirect('/')
  const key = table as keyof typeof destinations
  const url = '/?view=' + key
  const fail = () => redirect(url + '&error=save')
  const db = await database()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/')
  const id = read(form, 'id')
  const required = (name: string) => read(form, name) || fail()
  const optional = (name: string) => read(form, name) || null
  let result
  if (key === 'candidates' && !id) {
    result = await db.rpc('register_candidate', {
      first: required('first_name'), last: required('last_name'), licence: required('category'),
      phone_number: optional('phone'), assigned_instructor: optional('instructor_id'), assigned_vehicle: optional('vehicle_id'),
    })
  } else {
    const values: Record<string, string | number | null> = {
      candidates: () => ({
        first_name: required('first_name'), last_name: required('last_name'), category: required('category'),
        phone: optional('phone'), instructor_id: optional('instructor_id'), vehicle_id: optional('vehicle_id'), status: required('status'),
      }),
      instructors: () => ({ name: required('name'), phone: optional('phone') }),
      vehicles: () => ({ name: required('name'), registration: required('registration') }),
      lessons: () => ({
        candidate_id: required('candidate_id'), instructor_id: optional('instructor_id'), vehicle_id: optional('vehicle_id'),
        lesson_date: required('lesson_date'), kind: required('kind'), minutes: Number(required('minutes')), notes: optional('notes'),
      }),
    }[key]()
    result = id ? await db.from(key).update(values).eq('id', id).select('id').single() : await db.from(key).insert(values)
  }
  if (result.error) fail()
  redirect(url + '&saved=1')
}
