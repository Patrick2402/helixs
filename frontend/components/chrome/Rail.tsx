'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const ITEMS = [
  {
    id: 'overview',  href: '/dashboard',
    d: 'M3 12 12 3l9 9M5 10v10h14V10',
  },
  {
    id: 'findings',  href: '/findings',
    d: 'M3 6h18M3 12h18M3 18h12',
  },
  {
    id: 'inventory', href: '/inventory',
    d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  },
  {
    id: 'accounts',  href: '/accounts',
    d: 'M6 19a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.8-1.5A4 4 0 0 1 17 19H6z',
  },
]

function activeId(pathname: string) {
  if (pathname.startsWith('/findings')) return 'findings'
  if (pathname.startsWith('/inventory')) return 'inventory'
  if (pathname.startsWith('/accounts'))  return 'accounts'
  return 'overview'
}

export default function Rail() {
  const pathname = usePathname()
  const active = activeId(pathname)

  return (
    <div className="tx-rail">
      <div className="tx-rail-num">00</div>
      {ITEMS.map(b => (
        <Link key={b.id} href={b.href} className={`tx-rail-btn${active === b.id ? ' on' : ''}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={b.d}/>
          </svg>
        </Link>
      ))}
      <div style={{ flex: 1 }}/>
      <div className="tx-rail-num">N1</div>
    </div>
  )
}
