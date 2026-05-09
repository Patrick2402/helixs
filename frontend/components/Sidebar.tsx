'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const nav = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="1" y="1" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
        <rect x="9" y="1" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
        <rect x="1" y="9" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
        <rect x="9" y="9" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
      </svg>
    ),
  },
  {
    href: '/accounts',
    label: 'AWS Accounts',
    icon: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M8 1.5L14 5V11L8 14.5L2 11V5L8 1.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/>
        <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.2"/>
      </svg>
    ),
  },
  {
    href: '/findings',
    label: 'Findings',
    icon: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.4"/>
        <path d="M7 4.5V7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        <circle cx="7" cy="9.5" r="0.7" fill="currentColor"/>
        <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
      </svg>
    ),
  },
  {
    href: '/inventory',
    label: 'Inventory',
    icon: (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <rect x="1" y="1" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
        <rect x="1" y="8" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
        <path d="M9 3.5H15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        <path d="M9 10.5H15" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        <path d="M9 6H13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        <path d="M9 13H13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
      </svg>
    ),
  },
]

export default function Sidebar({ userEmail }: { userEmail: string }) {
  const pathname = usePathname()
  const router = useRouter()

  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  const initials = userEmail.split('@')[0].slice(0, 2).toUpperCase()

  return (
    <aside style={{
      width: '220px',
      minWidth: '220px',
      background: 'var(--surface)',
      borderRight: '1px solid rgba(255,255,255,0.08)',
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      position: 'sticky',
      top: 0,
      boxShadow: '4px 0 20px rgba(0,0,0,0.5)',
    }}>

      {/* Logo */}
      <div style={{ padding: '22px 20px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '32px',
            height: '32px',
            background: 'rgba(99,102,241,0.15)',
            border: '1px solid rgba(99,102,241,0.3)',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L14.5 4.75V11.25L8 15L1.5 11.25V4.75L8 1Z" fill="rgba(99,102,241,0.2)" stroke="rgba(99,102,241,0.9)" strokeWidth="1"/>
              <path d="M8 4.5L11 6.25V9.75L8 11.5L5 9.75V6.25L8 4.5Z" fill="none" stroke="rgba(99,102,241,0.5)" strokeWidth="0.8"/>
              <circle cx="8" cy="8" r="1.5" fill="#6366f1"/>
            </svg>
          </div>
          <div>
            <div style={{
              fontSize: '16px',
              fontWeight: 700,
              color: 'var(--text-1)',
              letterSpacing: '-0.01em',
              lineHeight: 1.2,
            }}>
              Helixs
            </div>
            <div style={{
              fontSize: '10px',
              fontWeight: 600,
              color: 'var(--text-3)',
              letterSpacing: '0.10em',
              marginTop: '2px',
            }}>
              IAM SECURITY
            </div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '8px 10px', marginTop: '4px' }}>
        {nav.map(({ href, label, icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={active ? 'nav-active' : ''}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 12px',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: active ? 600 : 400,
                color: active ? 'var(--accent-2)' : 'var(--text-2)',
                textDecoration: 'none',
                marginBottom: '2px',
                borderLeft: '2px solid transparent',
                transition: 'color 0.15s, background 0.15s',
              }}
              onMouseEnter={e => {
                if (!active) {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'rgba(255,255,255,0.04)'
                  el.style.color = 'var(--text-1)'
                }
              }}
              onMouseLeave={e => {
                if (!active) {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'transparent'
                  el.style.color = 'var(--text-2)'
                }
              }}
            >
              {icon}
              {label}
            </Link>
          )
        })}
      </nav>

      {/* User footer */}
      <div style={{ padding: '12px 14px', borderTop: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <div style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            background: 'rgba(99,102,241,0.15)',
            border: '1px solid rgba(99,102,241,0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--accent-2)',
            flexShrink: 0,
            letterSpacing: '0.04em',
          }}>
            {initials}
          </div>
          <p style={{
            fontSize: '12px',
            fontWeight: 500,
            color: 'var(--text-2)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
            minWidth: 0,
          }}>
            {userEmail}
          </p>
        </div>
        <button
          onClick={signOut}
          className="btn-ghost"
          style={{ width: '100%', fontSize: '12px', padding: '7px 10px', borderRadius: '7px' }}
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
