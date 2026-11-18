'use client'

import Link from 'next/link'
import { useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { saveAppointment } from './appointment-actions'

export default function AppointmentForm({ children, cancel }: { children: ReactNode, cancel: string }) {
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const entries = new FormData(event.currentTarget)
    setError('')
    startTransition(async () => setError(await saveAppointment(entries)))
  }

  return <form onSubmit={submit}>
    {error && <p className="notice" role="alert">{error}</p>}
    {children}
    <div className="actions">
      <button className="primary" disabled={pending}>{pending ? 'Се зачувува…' : 'Зачувај термин'}</button>
      <Link href={cancel}>Откажи</Link>
    </div>
  </form>
}
