'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Account = {
  id: string
  account_id: string
  account_alias: string | null
  role_arn: string
  external_id: string | null
  status: string
  last_scanned_at: string | null
  created_at: string
}

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080'

const TRUST_POLICY = `{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "AWS": "arn:aws:iam::YOUR_HELIXS_ACCOUNT:root"
    },
    "Action": "sts:AssumeRole",
    "Condition": {
      "StringEquals": {
        "sts:ExternalId": "YOUR_EXTERNAL_ID"
      }
    }
  }]
}`

/* ── Add account modal ─────────────────────────────────────────── */
function AddModal({
  orgId,
  onClose,
  onAdded,
}: {
  orgId: string
  onClose: () => void
  onAdded: (acc: Account) => void
}) {
  const [form, setForm]         = useState({ account_id: '', role_arn: '', external_id: '', alias: '' })
  const [formError, setError]   = useState('')
  const [loading, setLoading]   = useState(false)

  function setField(f: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm(p => ({ ...p, [f]: e.target.value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch(`${API}/api/v1/accounts/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account_id: form.account_id, role_arn: form.role_arn, external_id: form.external_id }),
      })
      if (!res.ok) {
        const body = await res.json()
        throw new Error(body.error ?? 'Verification failed')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Cannot connect to backend')
      setLoading(false)
      return
    }

    const supabase = createClient()
    const { data, error } = await supabase
      .from('aws_accounts')
      .insert({
        org_id: orgId,
        account_id: form.account_id,
        account_alias: form.alias || null,
        role_arn: form.role_arn,
        external_id: form.external_id || null,
        status: 'active',
      })
      .select()
      .single()

    if (error || !data) {
      setError(error?.message ?? 'Failed to save account')
      setLoading(false)
      return
    }

    onAdded(data)
    setLoading(false)
    onClose()
  }

  const fields = [
    { label: 'ACCOUNT ID',  field: 'account_id',  placeholder: '123456789012',                                  required: true },
    { label: 'ROLE ARN',    field: 'role_arn',     placeholder: 'arn:aws:iam::123456789012:role/HelixsScanner',  required: true },
    { label: 'EXTERNAL ID', field: 'external_id',  placeholder: 'Optional — recommended for security',          required: false },
    { label: 'ALIAS',       field: 'alias',        placeholder: 'e.g. Production',                              required: false },
  ]

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'rgba(4,7,15,0.88)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="tx-panel" style={{ width: '100%', maxWidth: 480 }}>
        <div className="tx-panel-head">
          <span className="id">M-001</span>
          <span>Connect AWS Account</span>
          <button
            onClick={onClose}
            style={{
              marginLeft: 'auto', background: 'transparent', border: 'none',
              color: 'var(--c-fg-3)', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: '0 4px',
            }}
          >×</button>
        </div>

        <div className="tx-panel-body" style={{ padding: '20px 24px 24px' }}>
          <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-3)', letterSpacing: '0.08em', marginBottom: 18 }}>
            Helixs will assume the role via STS to scan IAM resources. Read-only.
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {fields.map(({ label, field, placeholder, required }) => (
              <div key={field}>
                <label style={{
                  display: 'block', fontFamily: 'var(--f-mono)', fontSize: 9.5,
                  color: 'var(--c-fg-4)', letterSpacing: '0.18em', marginBottom: 6, textTransform: 'uppercase',
                }}>
                  {label}
                </label>
                <input
                  type="text"
                  className="tx-input"
                  placeholder={placeholder}
                  value={form[field as keyof typeof form]}
                  onChange={setField(field)}
                  required={required}
                  style={{ fontSize: 12 }}
                />
              </div>
            ))}

            {formError && (
              <div style={{
                background: 'rgba(255,56,89,0.06)', border: '1px solid rgba(255,56,89,0.25)',
                boxShadow: 'inset 2px 0 0 var(--c-crit)', padding: '10px 14px',
                fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-crit)', letterSpacing: '0.04em',
              }}>
                {formError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button type="button" className="tx-btn" onClick={onClose} style={{ flex: 1 }}>
                Cancel
              </button>
              <button type="submit" className="tx-btn live" disabled={loading} style={{ flex: 2 }}>
                {loading ? 'VERIFYING...' : 'CONNECT ACCOUNT →'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

/* ── Main ──────────────────────────────────────────────────────── */
export default function AccountsClient({
  accounts: initial,
  orgId,
}: {
  accounts: Account[]
  orgId: string
}) {
  const router = useRouter()
  const [accounts, setAccounts] = useState(initial)
  const [showModal, setShowModal] = useState(false)
  const [scanning, setScanning] = useState<string | null>(null)

  async function scanAccount(acc: Account) {
    setScanning(acc.id)
    try {
      const res = await fetch(`${API}/api/v1/accounts/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role_arn: acc.role_arn, external_id: acc.external_id, account_db_id: acc.id }),
      })
      if (!res.ok) throw new Error('Scan failed')

      const { findings, snapshot } = await res.json()
      const supabase = createClient()
      const scanFindings: Record<string, unknown>[] = findings ?? []

      // Load all existing findings for this account
      const { data: existing } = await supabase
        .from('findings')
        .select('id, type, resource, status')
        .eq('account_id', acc.id)

      const existingMap = new Map(
        (existing ?? []).map(f => [`${f.type}||${f.resource}`, f])
      )
      const currentKeys = new Set(
        scanFindings.map(f => `${f.type}||${f.resource}`)
      )

      // Insert brand-new findings; re-open resolved ones; skip suppressed
      const toInsert = scanFindings
        .map(({ id: _id, created_at: _ca, updated_at: _ua, ...f }: Record<string, unknown>) => ({ ...f, org_id: orgId } as Record<string, unknown>))
        .filter(f => {
          const ex = existingMap.get(`${f['type']}||${f['resource']}`)
          return !ex || ex.status === 'resolved'
        })

      if (toInsert.length) {
        await supabase.from('findings').upsert(toInsert, {
          onConflict: 'account_id,type,resource',
          ignoreDuplicates: false,
        })
      }

      // Auto-resolve open findings that no longer appear in the scan
      const toResolve = (existing ?? [])
        .filter(f => f.status === 'open' && !currentKeys.has(`${f.type}||${f.resource}`))
        .map(f => f.id)
      if (toResolve.length) {
        await supabase.from('findings').update({ status: 'resolved' }).in('id', toResolve)
      }

      if (snapshot) {
        await supabase.from('iam_snapshots').insert({
          org_id: orgId, account_id: acc.id,
          users: snapshot.users ?? [], roles: snapshot.roles ?? [],
          policies: snapshot.policies ?? [], groups: snapshot.groups ?? [],
          scanned_at: new Date().toISOString(),
        })
      }

      await supabase.from('aws_accounts').update({ last_scanned_at: new Date().toISOString() }).eq('id', acc.id)
      setAccounts(prev => prev.map(a => a.id === acc.id ? { ...a, last_scanned_at: new Date().toISOString() } : a))
      router.refresh()
    } catch {
      // silent — future: toast
    } finally {
      setScanning(null)
    }
  }

  async function scanAll() {
    for (const acc of accounts) {
      await scanAccount(acc)
    }
  }

  function fmtDate(d: string | null) {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: 'var(--c-line)', marginTop: 36 }}>

        {/* Left — connected accounts */}
        <div className="tx-panel" style={{ border: 'none' }}>
          <div className="tx-panel-head">
            <span className="id">A-001</span>
            <span>Connected</span>
            <span className="ct">{accounts.length} accounts</span>
          </div>

          {accounts.length === 0 ? (
            <div style={{ padding: '40px 24px', textAlign: 'center', fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-4)', letterSpacing: '0.10em' }}>
              NO ACCOUNTS CONNECTED.
            </div>
          ) : (
            accounts.map((acc, i) => (
              <div
                key={acc.id}
                style={{
                  display: 'grid', gridTemplateColumns: '1fr 100px 80px',
                  padding: '14px 16px', gap: 12, alignItems: 'center',
                  borderBottom: i < accounts.length - 1 ? '1px solid var(--c-line)' : 'none',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--f-sans)', fontSize: 14, fontWeight: 500, color: 'var(--c-fg)', marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {acc.account_alias || acc.account_id}
                  </div>
                  <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {acc.role_arn}
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-3)', letterSpacing: '0.04em' }}>
                  {fmtDate(acc.last_scanned_at)}
                </div>
                <button
                  className="tx-btn sm"
                  onClick={() => scanAccount(acc)}
                  disabled={scanning === acc.id}
                >
                  {scanning === acc.id ? 'SCANNING...' : 'SCAN ⟳'}
                </button>
              </div>
            ))
          )}
        </div>

        {/* Right — trust policy */}
        <div className="tx-panel" style={{ border: 'none', borderLeft: '1px solid var(--c-line)' }}>
          <div className="tx-panel-head">
            <span className="id">T-001</span>
            <span>Trust Policy</span>
          </div>
          <div className="tx-panel-body">
            <pre style={{
              fontFamily: 'var(--f-mono)', fontSize: 11.5, color: 'var(--c-fg-2)',
              lineHeight: 1.7, overflowX: 'auto',
              whiteSpace: 'pre-wrap', wordBreak: 'break-all',
            }}>
              {TRUST_POLICY}
            </pre>
            <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-4)', letterSpacing: '0.08em' }}>ATTACH:</span>
              {['SecurityAudit', 'IAMReadOnlyAccess'].map(p => (
                <span key={p} style={{
                  fontFamily: 'var(--f-mono)', fontSize: 10.5, letterSpacing: '0.08em',
                  color: 'var(--c-live)', border: '1px solid var(--c-live)',
                  padding: '2px 8px', background: 'rgba(91,230,255,0.04)',
                }}>
                  {p}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom action row */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
        <button className="tx-btn" onClick={() => setShowModal(true)}>
          + ADD ACCOUNT
        </button>
        <button className="tx-btn live" onClick={scanAll} disabled={scanning !== null || accounts.length === 0}>
          RE-SCAN ALL
        </button>
      </div>

      {showModal && (
        <AddModal
          orgId={orgId}
          onClose={() => setShowModal(false)}
          onAdded={acc => { setAccounts(prev => [acc, ...prev]); router.refresh() }}
        />
      )}
    </div>
  )
}
