'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV = [
  { id: 'overview',  num: '00', label: 'Overview',  href: '/dashboard' },
  { id: 'findings',  num: '01', label: 'Findings',  href: '/findings' },
  { id: 'inventory', num: '03', label: 'Inventory', href: '/inventory' },
  { id: 'accounts',  num: '04', label: 'Accounts',  href: '/accounts' },
]

function activeId(pathname: string) {
  if (pathname.startsWith('/findings')) return 'findings'
  if (pathname.startsWith('/inventory')) return 'inventory'
  if (pathname.startsWith('/accounts'))  return 'accounts'
  return 'overview'
}

export default function CommandBar() {
  const pathname = usePathname()
  const active = activeId(pathname)

  return (
    <div className="tx-cmd">
      {/* Brand */}
      <div className="tx-cmd-brand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path d="m12 2 9 5.2v9.6L12 22l-9-5.2V7.2z" stroke="#e8eaed" strokeWidth="1.4"/>
          <path d="M8 8c2 1.6 6 1.6 8 0M8 12c2 1.6 6 1.6 8 0M8 16c2 1.6 6 1.6 8 0" stroke="#5be6ff" strokeWidth="1.2" strokeLinecap="round"/>
        </svg>
        <div>
          <div className="tx-brand-name">HELIXS</div>
          <div className="tx-brand-tag">IAM · OPS</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="tx-nav">
        {NAV.map(p => (
          <Link key={p.id} href={p.href} className={`tx-nav-item${active === p.id ? ' active' : ''}`}>
            <span className="num">{p.num}</span>
            <span>{p.label}</span>
          </Link>
        ))}
      </nav>

      <div className="tx-cmd-spacer"/>

      {/* Search slot */}
      <div className="tx-cmd-search">
        <span style={{ color: 'var(--c-fg-4)' }}>{'>'}</span>
        <span>search · resource · arn · finding-id…</span>
        <span className="key">⌘K</span>
      </div>

      {/* Live indicator */}
      <div className="tx-cmd-meta">
        <span className="live">LIVE</span>
      </div>
    </div>
  )
}
