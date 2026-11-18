'use server'

import { redirect } from 'next/navigation'
import { configured, database } from '../lib/db'

export async function saveAppointment(form: FormData) {
  if (!configured) redirect('/')
  const db = await database()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/')
  const read = (name: string) => String(form.get(name) ?? '').trim()
  const start = read('starts_at')
  const end = read('ends_at')
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
  if (!timestamp.test(start) || !timestamp.test(end) || end <= start) {
    return 'Крајот на терминот треба да биде по почетокот.'
  }
  const values = {
    candidate_id: read('candidate_id'),
    instructor_id: read('instructor_id') || null,
    vehicle_id: read('vehicle_id') || null,
    starts_at: start,
    ends_at: end,
    kind: read('kind'),
    status: read('status'),
    notes: read('notes') || null,
  }
  const id = read('id')
  const result = id
    ? await db.from('appointments').update(values).eq('id', id).select('id').single()
    : await db.from('appointments').insert(values)
  if (result.error?.code === '23P01') {
    return 'Кандидатот, инструкторот или возилото веќе има термин во овој период.'
  }
  if (result.error) return 'Терминот не е зачуван. Проверете ги податоците и обидете се повторно.'
  redirect('/?view=appointments&saved=1&day=' + start.slice(0, 10))
}
