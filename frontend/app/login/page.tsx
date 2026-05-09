'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)
  const [utc, setUtc]           = useState('')

  useEffect(() => {
    function tick() { setUtc(new Date().toISOString().slice(0, 19) + 'Z') }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setError(error.message); setLoading(false) }
    else router.push('/dashboard')
  }

  return (
    <div style={{
      height: '100%', overflow: 'hidden', position: 'relative',
      background: 'var(--c-bg)',
      display: 'grid', placeItems: 'center',
      fontFamily: 'var(--f-mono)',
    }}>
      {/* Graph-paper grid */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        backgroundImage: 'linear-gradient(var(--c-grid) 1px, transparent 1px), linear-gradient(90deg, var(--c-grid) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        maskImage: 'radial-gradient(ellipse at center, #000 40%, transparent 90%)',
      }}/>

      {/* Crosshairs */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: 'linear-gradient(90deg, transparent, var(--c-line-2) 30%, var(--c-line-2) 70%, transparent)' }}/>
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, background: 'linear-gradient(180deg, transparent, var(--c-line-2) 30%, var(--c-line-2) 70%, transparent)' }}/>
      </div>

      {/* Corner coords */}
      <div style={{ position: 'absolute', top: 18, left: 24, fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.16em' }}>
        HELIXS · IAM-OPS · v0.4.2
      </div>
      <div style={{ position: 'absolute', top: 18, right: 24, fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.16em' }}>
        {utc}
      </div>
      <div style={{ position: 'absolute', bottom: 18, left: 24, fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.16em' }}>
        SECURE · TLS 1.3 · TOKEN BOUND
      </div>
      <div style={{ position: 'absolute', bottom: 18, right: 24, fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.16em' }}>
        NODE · eu-central-1 · A12
      </div>

      {/* Main panel */}
      <div style={{ width: 460, position: 'relative', zIndex: 2 }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 36 }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
            <path d="m12 2 9 5.2v9.6L12 22l-9-5.2V7.2z" stroke="#e8eaed" strokeWidth="1.4"/>
            <path d="M8 8c2 1.6 6 1.6 8 0M8 12c2 1.6 6 1.6 8 0M8 16c2 1.6 6 1.6 8 0" stroke="#5be6ff" strokeWidth="1.2" strokeLinecap="round"/>
          </svg>
          <div>
            <div style={{ fontFamily: 'var(--f-sans)', fontSize: 22, fontWeight: 500, letterSpacing: '0.04em' }}>HELIXS</div>
            <div style={{ fontSize: 10, color: 'var(--c-fg-3)', letterSpacing: '0.24em', marginTop: 2 }}>IAM · OPS · CONSOLE</div>
          </div>
        </div>

        <h1 className="tx-serif" style={{ fontSize: 56, lineHeight: 0.95, letterSpacing: '-0.02em', marginBottom: 28 }}>
          Sign in to your<br/>security workspace.
        </h1>

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[
            { label: 'EMAIL',    type: 'email',    value: email,    set: setEmail,    ph: 'you@company.com' },
            { label: 'PASSWORD', type: 'password', value: password, set: setPassword, ph: '••••••••••••' },
          ].map(f => (
            <div key={f.label}>
              <div className="tx-eye" style={{ marginBottom: 8 }}>{f.label}</div>
              <input
                type={f.type}
                value={f.value}
                onChange={e => f.set(e.target.value)}
                placeholder={f.ph}
                required
                className="tx-input"
              />
            </div>
          ))}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--c-fg-3)', letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer' }}>
              <span style={{ width: 12, height: 12, border: '1px solid var(--c-line-2)', display: 'inline-block', flexShrink: 0 }}/>
              REMEMBER · 30D
            </label>
            <span style={{ fontSize: 11, color: 'var(--c-live)', cursor: 'pointer', letterSpacing: '0.1em' }}>
              RECOVER →
            </span>
          </div>

          {error && (
            <div style={{
              padding: '10px 14px', border: '1px solid var(--c-crit)',
              borderLeft: '3px solid var(--c-crit)',
              background: 'rgba(255,56,89,0.06)',
              fontSize: 12, color: 'var(--c-crit)', lineHeight: 1.5,
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="tx-btn live"
            style={{ marginTop: 14, padding: '12px 0', justifyContent: 'center', letterSpacing: '0.24em', width: '100%' }}
          >
            {loading ? 'AUTHENTICATING…' : 'AUTHENTICATE →'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 10, color: 'var(--c-fg-4)', margin: '6px 0', letterSpacing: '0.18em' }}>
            <div style={{ flex: 1, height: 1, background: 'var(--c-line)' }}/>
            OR
            <div style={{ flex: 1, height: 1, background: 'var(--c-line)' }}/>
          </div>

          <Link
            href="/register"
            className="tx-btn"
            style={{ padding: '11px 0', justifyContent: 'center', display: 'flex', textDecoration: 'none' }}
          >
            CREATE ACCOUNT
          </Link>
        </form>
      </div>
    </div>
  )
}
