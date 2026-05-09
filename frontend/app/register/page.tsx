'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({ fullName: '', orgName: '', email: '', password: '' })
  const [error, setError]   = useState('')
  const [loading, setLoading] = useState(false)
  const [utc, setUtc]         = useState('')

  useEffect(() => {
    function tick() { setUtc(new Date().toISOString().slice(0, 19) + 'Z') }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  function set(field: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm(prev => ({ ...prev, [field]: e.target.value }))
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const supabase = createClient()

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
    })

    if (signUpError) {
      setError(signUpError.message)
      setLoading(false)
      return
    }

    let userId = signUpData.user?.id
    if (!signUpData.session) {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: form.email,
        password: form.password,
      })
      if (signInError || !signInData.user) {
        setError('Account created — check your email to confirm before signing in.')
        setLoading(false)
        return
      }
      userId = signInData.user.id
    }

    if (!userId) {
      setError('Sign up failed — no user ID returned')
      setLoading(false)
      return
    }

    const slug = form.orgName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-')

    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .insert({ name: form.orgName, slug: `${slug}-${Date.now()}` })
      .select()
      .single()

    if (orgError || !org) {
      setError(`Failed to create organization: ${orgError?.message}`)
      setLoading(false)
      return
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: userId, org_id: org.id, full_name: form.fullName, role: 'owner' })

    if (profileError) {
      setError(`Failed to create profile: ${profileError.message}`)
      setLoading(false)
      return
    }

    router.push('/dashboard')
  }

  const fields = [
    { label: 'FULL NAME',    field: 'fullName', type: 'text',     ph: 'John Doe' },
    { label: 'ORGANIZATION', field: 'orgName',  type: 'text',     ph: 'Acme Security Ltd.' },
    { label: 'EMAIL',        field: 'email',    type: 'email',    ph: 'you@company.com' },
    { label: 'PASSWORD',     field: 'password', type: 'password', ph: '••••••••••••' },
  ]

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

        <h1 className="tx-serif" style={{ fontSize: 48, lineHeight: 0.95, letterSpacing: '-0.02em', marginBottom: 28 }}>
          Create your<br/>security workspace.
        </h1>

        <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {fields.map(f => (
            <div key={f.field}>
              <div className="tx-eye" style={{ marginBottom: 8 }}>{f.label}</div>
              <input
                type={f.type}
                value={form[f.field as keyof typeof form]}
                onChange={set(f.field)}
                placeholder={f.ph}
                required
                className="tx-input"
              />
            </div>
          ))}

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
            style={{ marginTop: 10, padding: '12px 0', justifyContent: 'center', letterSpacing: '0.24em', width: '100%' }}
          >
            {loading ? 'PROVISIONING…' : 'CREATE WORKSPACE →'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 10, color: 'var(--c-fg-4)', margin: '4px 0', letterSpacing: '0.18em' }}>
            <div style={{ flex: 1, height: 1, background: 'var(--c-line)' }}/>
            OR
            <div style={{ flex: 1, height: 1, background: 'var(--c-line)' }}/>
          </div>

          <Link
            href="/login"
            className="tx-btn"
            style={{ padding: '11px 0', justifyContent: 'center', display: 'flex', textDecoration: 'none' }}
          >
            SIGN IN →
          </Link>
        </form>
      </div>
    </div>
  )
}
