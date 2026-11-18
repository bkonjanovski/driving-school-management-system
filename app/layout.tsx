import type { ReactNode } from 'react'
import './style.css'

export const metadata = {
  title: 'Авто школа Старс Инженеринг',
  icons: { icon: '/branding/favicon.ico' },
  description: 'Систем за управување со авто школа',
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="mk"><body>{children}</body></html>
}
