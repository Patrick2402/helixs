'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type Finding = {
  id: string
  type: string
  severity: string
  title: string
  description: string | null
  resource: string | null
  status: string
  created_at: string
  aws_accounts?: { account_id: string; account_alias: string | null } | null
}

type Account = { id: string; account_id: string; account_alias: string | null }
type SortField = 'severity' | 'date' | 'title'
type SortDir   = 'asc' | 'desc'

const SEVERITIES = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const
const TYPES      = ['ALL', 'PRIV_ESC', 'OVERPERMISSIVE', 'MISSING_MFA', 'UNUSED_RESOURCE', 'CRED', 'HYGIENE'] as const
const STATUSES   = ['ALL', 'open', 'resolved', 'suppressed'] as const

const TYPE_LABELS: Record<string, string> = {
  PRIV_ESC:        'PRIV-ESC',
  OVERPERMISSIVE:  'OVERPERM',
  MISSING_MFA:     'MFA',
  UNUSED_RESOURCE: 'UNUSED',
  CRED:            'CRED',
  HYGIENE:         'HYGIENE',
}

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1,
}

const SEV_CLASS: Record<string, string> = {
  CRITICAL: 'crit', HIGH: 'high', MEDIUM: 'med', LOW: 'low',
}

function applySort(items: Finding[], by: SortField, dir: SortDir): Finding[] {
  return [...items].sort((a, b) => {
    let cmp = 0
    if (by === 'severity') {
      cmp = (SEVERITY_ORDER[b.severity] ?? 0) - (SEVERITY_ORDER[a.severity] ?? 0)
    } else if (by === 'date') {
      cmp = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    } else if (by === 'title') {
      cmp = a.title.localeCompare(b.title)
    }
    return dir === 'asc' ? -cmp : cmp
  })
}

/* ── Sortable column header ─────────────────────────────────────── */
function SortCol({
  label, field, current, dir, onSort,
}: { label: string; field: SortField; current: SortField; dir: SortDir; onSort: (f: SortField) => void }) {
  const active = current === field
  return (
    <th
      onClick={() => onSort(field)}
      style={{ cursor: 'pointer', userSelect: 'none', color: active ? 'var(--c-live)' : undefined }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {label}
        {active ? (
          dir === 'desc'
            ? <span style={{ color: 'var(--c-live)' }}>↓</span>
            : <span style={{ color: 'var(--c-live)' }}>↑</span>
        ) : (
          <span style={{ color: 'var(--c-fg-4)' }}>↕</span>
        )}
      </span>
    </th>
  )
}

/* ── Filter chip ─────────────────────────────────────────────────── */
function Chip({ value, label, active, onClick }: {
  value: string; label: string; active: boolean; onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: 'var(--f-mono)', fontSize: 10.5, padding: '4px 10px',
        border: `1px solid ${active ? 'var(--c-live)' : 'var(--c-line-2)'}`,
        background: active ? 'rgba(91,230,255,0.06)' : 'transparent',
        color: active ? 'var(--c-live)' : 'var(--c-fg-3)',
        cursor: 'pointer', letterSpacing: '0.08em', textTransform: 'uppercase',
        transition: 'all 100ms',
      }}
    >
      {label}
    </button>
  )
}

/* ── ARN colouring helper ────────────────────────────────────────── */
function ArnLine({ arn }: { arn: string }) {
  const parts = arn.split(':')
  if (parts.length < 6) {
    return <div className="arn">{arn}</div>
  }
  const last = arn.split('/').pop() ?? parts[parts.length - 1]
  const prefix = arn.replace('/' + last, '').replace(last, '')
  return (
    <div className="arn">
      <span>{prefix}</span>
      <span className="seg">{last}</span>
    </div>
  )
}

/* ── Main client component ───────────────────────────────────────── */
export default function FindingsClient({
  findings,
  accounts: _accounts,
}: {
  findings: Finding[]
  accounts: Account[]
}) {
  const router = useRouter()
  const [severity, setSeverity] = useState('ALL')
  const [type, setType]         = useState('ALL')
  const [status, setStatus]     = useState('open')
  const [search, setSearch]     = useState('')
  const [sortBy, setSortBy]     = useState<SortField>('severity')
  const [sortDir, setSortDir]   = useState<SortDir>('desc')

  function handleSort(field: SortField) {
    if (sortBy === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortBy(field); setSortDir('desc') }
  }

  const q = search.trim().toLowerCase()

  const filtered = applySort(
    findings.filter(f =>
      (severity === 'ALL' || f.severity === severity) &&
      (type     === 'ALL' || f.type     === type)     &&
      (status   === 'ALL' || f.status   === status)   &&
      (!q || f.title.toLowerCase().includes(q) || (f.resource ?? '').toLowerCase().includes(q))
    ),
    sortBy, sortDir,
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* ── Filter strip ── */}
      <div style={{
        background: 'var(--c-bg-2)',
        padding: '14px 28px',
        borderBottom: '1px solid var(--c-line)',
        display: 'flex',
        gap: 20,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}>
        {/* SEV */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="tx-eye" style={{ marginRight: 4 }}>SEV</span>
          {SEVERITIES.map(v => (
            <Chip key={v} value={v} label={v === 'ALL' ? 'ALL' : v.slice(0, 4)} active={severity === v} onClick={() => setSeverity(v)}/>
          ))}
        </div>

        {/* TYPE */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="tx-eye" style={{ marginRight: 4 }}>TYPE</span>
          {TYPES.map(v => (
            <Chip key={v} value={v} label={v === 'ALL' ? 'ALL' : (TYPE_LABELS[v] ?? v)} active={type === v} onClick={() => setType(v)}/>
          ))}
        </div>

        {/* STAT */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="tx-eye" style={{ marginRight: 4 }}>STAT</span>
          {STATUSES.map(v => (
            <Chip key={v} value={v} label={v === 'ALL' ? 'ALL' : v} active={status === v} onClick={() => setStatus(v)}/>
          ))}
        </div>

        {/* Search */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-4)' }}>{'>'}</span>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="search..."
            style={{
              background: 'transparent', border: 'none', outline: 'none',
              fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-3)',
              width: 180, letterSpacing: '0.04em',
            }}
          />
          <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-4)', opacity: 0.5 }}>[/]</span>
        </div>
      </div>

      {/* ── Table ── */}
      {filtered.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-3)', letterSpacing: '0.10em' }}>
            NO FINDINGS MATCH THE CURRENT FILTERS
          </span>
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'auto' }}>
          <table className="tx-table" style={{ tableLayout: 'fixed', width: '100%' }}>
            <colgroup>
              <col style={{ width: 36 }}/>
              <col style={{ width: 68 }}/>
              <col style={{ width: 84 }}/>
              <col style={{ width: '1fr' }}/>
              <col style={{ width: 88 }}/>
              <col style={{ width: 100 }}/>
              <col style={{ width: 84 }}/>
              <col style={{ width: 24 }}/>
            </colgroup>
            <thead>
              <tr>
                <th>#</th>
                <th>SEV</th>
                <th>ID</th>
                <SortCol label="Finding"  field="title"    current={sortBy} dir={sortDir} onSort={handleSort}/>
                <th>Type</th>
                <th>Status</th>
                <SortCol label="Detected" field="date"     current={sortBy} dir={sortDir} onSort={handleSort}/>
                <th/>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f, i) => {
                const sc = SEV_CLASS[f.severity] ?? 'none'
                const resourceShort = f.resource
                  ? (f.resource.split('/').pop() ?? f.resource.split(':').pop() ?? f.resource)
                  : null
                return (
                  <tr
                    key={f.id}
                    className={sc}
                    onClick={() => router.push('/findings/' + f.id)}
                  >
                    <td className="tx-row-num">{i + 1}</td>
                    <td><span className={`tx-tag ${sc}`}>{f.severity.slice(0, 4)}</span></td>
                    <td style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-4)', letterSpacing: '0.06em' }}>
                      {f.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td>
                      <div className="ttl" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {f.title}
                      </div>
                      {resourceShort && (
                        f.resource && f.resource.startsWith('arn:')
                          ? <ArnLine arn={f.resource}/>
                          : <div className="arn">{resourceShort}</div>
                      )}
                    </td>
                    <td>
                      <span style={{
                        fontFamily: 'var(--f-mono)', fontSize: 10, letterSpacing: '0.08em',
                        border: '1px solid var(--c-line-2)', padding: '1px 6px',
                        color: 'var(--c-fg-3)', textTransform: 'uppercase',
                        whiteSpace: 'nowrap',
                      }}>
                        {TYPE_LABELS[f.type] ?? f.type}
                      </span>
                    </td>
                    <td><span className={`tx-stat ${f.status}`}>{f.status}</span></td>
                    <td style={{ color: 'var(--c-fg-3)', fontSize: 10.5, letterSpacing: '0.04em' }}>
                      {new Date(f.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </td>
                    <td className="tx-chev">›</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
