'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/* ── Types ─────────────────────────────────────────────────────────── */
type IAMUser = {
  arn: string; username: string; user_id: string
  attached_policies: string[]; groups: string[]
  has_mfa: boolean; password_last_used: string | null
}
type IAMRole = {
  arn: string; role_name: string; role_id: string
  trust_policy: string; attached_policies: string[]
  last_used: string | null
}
type IAMPolicy = {
  arn: string; policy_name: string; policy_id: string
  document: string; is_aws_managed: boolean
}
type IAMGroup = {
  arn: string; group_name: string; group_id: string
  attached_policies: string[]; members: string[]
}
type Snapshot = {
  id: string; scanned_at: string; account_id: string
  users: IAMUser[]; roles: IAMRole[]; policies: IAMPolicy[]; groups: IAMGroup[]
  aws_accounts: { account_id: string; account_alias: string | null } | null
}
type Finding = {
  id: string; type: string; severity: string; title: string
  description: string | null; resource: string | null; status: string; created_at: string
}
type Tab = 'users' | 'roles' | 'policies' | 'groups'
type DrawerItem =
  | { type: 'users';    data: IAMUser    & { _snap: Snapshot } }
  | { type: 'roles';    data: IAMRole    & { _snap: Snapshot } }
  | { type: 'policies'; data: IAMPolicy  & { _snap: Snapshot } }
  | { type: 'groups';   data: IAMGroup   & { _snap: Snapshot } }

/* ── Helpers ─────────────────────────────────────────────────────── */
function isAdmin(p: string[]) {
  return p?.some(x => x.includes('AdministratorAccess'))
}

function parseTrustPrincipals(raw: string): string {
  try {
    const obj = JSON.parse(decodeURIComponent(raw))
    const principals: string[] = obj.Statement?.flatMap((s: { Principal: unknown }) => {
      const p = s.Principal as Record<string, string | string[]>
      if (typeof p === 'string') return [p]
      if (p?.AWS) return Array.isArray(p.AWS) ? p.AWS : [p.AWS]
      if (p?.Service) return (Array.isArray(p.Service) ? p.Service : [p.Service]).map((x: string) => x.replace('.amazonaws.com', ''))
      return []
    }) ?? []
    if (!principals.length) return '—'
    const short = principals.map(p => p.split(':').pop() ?? p)
    return short.slice(0, 2).join(', ') + (short.length > 2 ? ` +${short.length - 2}` : '')
  } catch { return '—' }
}

function formatDoc(raw: string): string {
  try { return JSON.stringify(JSON.parse(decodeURIComponent(raw)), null, 2) } catch { return raw }
}

function shortARN(arn: string) { return arn.split(':').pop() ?? arn }

function fmtDate(d: string | null | undefined) {
  if (!d) return '—'
  const date = new Date(d)
  const sec  = Math.floor((Date.now() - date.getTime()) / 1000)
  if (sec < 60)          return `${sec}s ago`
  if (sec < 3600)        return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400)       return `${Math.floor(sec / 3600)}h ago`
  if (sec < 86400 * 7)   return `${Math.floor(sec / 86400)}d ago`
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function relatedFindings(arn: string, name: string, findings: Finding[]): Finding[] {
  return findings.filter(f =>
    f.resource && (f.resource.includes(arn) || f.resource.endsWith('/' + name) || f.resource === name)
  )
}

const SEV_COL: Record<string, string> = {
  CRITICAL: 'var(--c-crit)', HIGH: 'var(--c-high)', MEDIUM: 'var(--c-med)', LOW: 'var(--c-low)',
}
const SEV_CLASS: Record<string, string> = {
  CRITICAL: 'crit', HIGH: 'high', MEDIUM: 'med', LOW: 'low',
}

/* ── Drawer ──────────────────────────────────────────────────────── */
function Drawer({ item, findings, onClose }: {
  item: DrawerItem | null; findings: Finding[]; onClose: () => void
}) {
  const router = useRouter()
  const [drawerTab, setDrawerTab] = useState<'identity' | 'policies' | 'findings'>('identity')

  if (!item) {
    return (
      <div style={{
        background: 'var(--c-bg)', borderLeft: '1px solid var(--c-line)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-4)',
        letterSpacing: '0.12em', textAlign: 'center', padding: 24,
      }}>
        SELECT AN ENTITY TO INSPECT
      </div>
    )
  }

  let entityName = ''
  let entityArn  = ''
  let related: Finding[] = []
  let initials   = 'EN'
  let adminColor = 'var(--c-fg-3)'
  let policies: string[] = []

  if (item.type === 'users') {
    const u = item.data
    entityName = u.username
    entityArn  = u.arn
    related    = relatedFindings(u.arn, u.username, findings)
    initials   = u.username.slice(0, 2).toUpperCase()
    adminColor = isAdmin(u.attached_policies) ? 'var(--c-crit)' : u.has_mfa ? 'var(--c-good)' : 'var(--c-amber)'
    policies   = u.attached_policies ?? []
  }
  if (item.type === 'roles') {
    const r = item.data
    entityName = r.role_name
    entityArn  = r.arn
    related    = relatedFindings(r.arn, r.role_name, findings)
    initials   = r.role_name.slice(0, 2).toUpperCase()
    adminColor = isAdmin(r.attached_policies) ? 'var(--c-crit)' : 'var(--c-low)'
    policies   = r.attached_policies ?? []
  }
  if (item.type === 'policies') {
    const p = item.data
    entityName = p.policy_name
    entityArn  = p.arn
    related    = relatedFindings(p.arn, p.policy_name, findings)
    initials   = p.policy_name.slice(0, 2).toUpperCase()
    adminColor = 'var(--c-med)'
    policies   = []
  }
  if (item.type === 'groups') {
    const g = item.data
    entityName = g.group_name
    entityArn  = g.arn
    related    = relatedFindings(g.arn, g.group_name, findings)
    initials   = g.group_name.slice(0, 2).toUpperCase()
    adminColor = 'var(--c-live)'
    policies   = g.attached_policies ?? []
  }

  return (
    <div style={{ background: 'var(--c-bg)', borderLeft: '1px solid var(--c-line)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Panel header */}
      <div className="tx-panel-head">
        <span className="id">D-001</span>
        <span>{item.type.toUpperCase()} · {entityName.length > 18 ? entityName.slice(0, 17) + '…' : entityName}</span>
        <button
          onClick={onClose}
          style={{
            marginLeft: 'auto', background: 'transparent', border: 'none',
            color: 'var(--c-fg-3)', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '0 4px',
          }}
        >
          ×
        </button>
      </div>

      {/* Avatar + name */}
      <div style={{ padding: '20px 20px 0', borderBottom: '1px solid var(--c-line)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <div style={{
            width: 44, height: 44, border: `1px solid ${adminColor}`, display: 'flex',
            alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            fontFamily: 'var(--f-mono)', fontSize: 13, color: adminColor, fontWeight: 700,
          }}>
            {initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="tx-serif" style={{ fontSize: 22, color: 'var(--c-fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {entityName}
            </div>
            <div style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', marginTop: 2 }}>
              {item.data._snap.aws_accounts?.account_alias ?? item.data._snap.aws_accounts?.account_id ?? '—'}
              {' · '}scanned {fmtDate(item.data._snap.scanned_at)}
            </div>
          </div>
        </div>

        {/* Inner tabs */}
        <div style={{ display: 'flex', borderTop: '1px solid var(--c-line)' }}>
          {(['identity', 'policies', 'findings'] as const).map(t => (
            <button
              key={t}
              onClick={() => setDrawerTab(t)}
              style={{
                flex: 1, padding: '8px 4px', border: 'none', background: 'transparent', cursor: 'pointer',
                fontFamily: 'var(--f-mono)', fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase',
                color: drawerTab === t ? 'var(--c-live)' : 'var(--c-fg-3)',
                borderBottom: drawerTab === t ? '1px solid var(--c-live)' : '1px solid transparent',
              }}
            >
              {t}{t === 'findings' && related.length > 0 ? ` (${related.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Tab body */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>

        {drawerTab === 'identity' && (
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: '6px 10px', alignItems: 'baseline' }}>
            {item.type === 'users' && (() => {
              const u = item.data as IAMUser & { _snap: Snapshot }
              return [
                ['Username', u.username, false],
                ['User ID', u.user_id, true],
                ['ARN', u.arn, true],
                ['MFA', u.has_mfa ? 'Enabled' : 'Disabled', false],
                ['Pwd last used', fmtDate(u.password_last_used), false],
              ]
            })().map(([l, v, mono]) => [
              <span key={`l-${l}`} style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{l as string}</span>,
              <span key={`v-${l}`} style={{ fontFamily: mono ? 'var(--f-mono)' : 'var(--f-sans)', fontSize: mono ? 10.5 : 12, color: 'var(--c-fg-2)', wordBreak: 'break-all', lineHeight: 1.5 }}>{v as string}</span>,
            ])}
            {item.type === 'roles' && (() => {
              const r = item.data as IAMRole & { _snap: Snapshot }
              return [
                ['Role name', r.role_name, false],
                ['Role ID', r.role_id, true],
                ['ARN', r.arn, true],
                ['Last used', fmtDate(r.last_used), false],
                ['Trusted by', parseTrustPrincipals(r.trust_policy), false],
              ]
            })().map(([l, v, mono]) => [
              <span key={`l-${l}`} style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{l as string}</span>,
              <span key={`v-${l}`} style={{ fontFamily: mono ? 'var(--f-mono)' : 'var(--f-sans)', fontSize: mono ? 10.5 : 12, color: 'var(--c-fg-2)', wordBreak: 'break-all', lineHeight: 1.5 }}>{v as string}</span>,
            ])}
            {item.type === 'policies' && (() => {
              const p = item.data as IAMPolicy & { _snap: Snapshot }
              return [
                ['Policy', p.policy_name, false],
                ['ID', p.policy_id, true],
                ['ARN', p.arn, true],
                ['Type', p.is_aws_managed ? 'AWS Managed' : 'Customer Managed', false],
              ]
            })().map(([l, v, mono]) => [
              <span key={`l-${l}`} style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{l as string}</span>,
              <span key={`v-${l}`} style={{ fontFamily: mono ? 'var(--f-mono)' : 'var(--f-sans)', fontSize: mono ? 10.5 : 12, color: 'var(--c-fg-2)', wordBreak: 'break-all', lineHeight: 1.5 }}>{v as string}</span>,
            ])}
            {item.type === 'groups' && (() => {
              const g = item.data as IAMGroup & { _snap: Snapshot }
              return [
                ['Group', g.group_name, false],
                ['ID', g.group_id, true],
                ['ARN', g.arn, true],
                ['Members', String(g.members?.length ?? 0), false],
              ]
            })().map(([l, v, mono]) => [
              <span key={`l-${l}`} style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{l as string}</span>,
              <span key={`v-${l}`} style={{ fontFamily: mono ? 'var(--f-mono)' : 'var(--f-sans)', fontSize: mono ? 10.5 : 12, color: 'var(--c-fg-2)', wordBreak: 'break-all', lineHeight: 1.5 }}>{v as string}</span>,
            ])}
          </div>
        )}

        {drawerTab === 'policies' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {item.type === 'policies' ? (
              <pre style={{
                fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-2)',
                background: 'var(--c-bg-2)', border: '1px solid var(--c-line)',
                padding: '12px', overflow: 'auto', maxHeight: 340, whiteSpace: 'pre-wrap', wordBreak: 'break-all',
              }}>
                {formatDoc((item.data as IAMPolicy & { _snap: Snapshot }).document) || 'No document'}
              </pre>
            ) : policies.length === 0 ? (
              <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-4)' }}>No attached policies</span>
            ) : (
              policies.map(pol => {
                const polName = pol.split('/').pop() ?? pol
                const admin = polName.includes('AdministratorAccess')
                return (
                  <div key={pol} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '8px 10px', border: '1px solid var(--c-line)',
                    background: admin ? 'rgba(255,56,89,0.03)' : 'transparent',
                  }}>
                    {admin && <span style={{ width: 4, height: 4, background: 'var(--c-crit)', flexShrink: 0 }}/>}
                    <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: admin ? 'var(--c-crit)' : 'var(--c-fg-2)' }}>
                      {polName}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        )}

        {drawerTab === 'findings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {related.length === 0 ? (
              <div style={{
                padding: '14px', border: '1px solid var(--c-line)',
                background: 'rgba(63,219,137,0.04)',
                fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-good)',
                letterSpacing: '0.08em',
              }}>
                ✓ NO FINDINGS LINKED TO THIS RESOURCE
              </div>
            ) : (
              related.map(f => {
                const sc = SEV_CLASS[f.severity] ?? 'none'
                const col = SEV_COL[f.severity] ?? 'var(--c-fg-3)'
                return (
                  <div
                    key={f.id}
                    onClick={() => router.push(`/findings/${f.id}`)}
                    style={{
                      padding: '10px 12px', border: '1px solid var(--c-line)',
                      boxShadow: `inset 2px 0 0 ${col}`,
                      cursor: 'pointer', background: 'transparent',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span className={`tx-tag ${sc}`} style={{ fontSize: 9, padding: '1px 5px' }}>{f.severity.slice(0, 4)}</span>
                      <span className={`tx-stat ${f.status}`} style={{ fontSize: 9 }}>{f.status}</span>
                    </div>
                    <div style={{ fontFamily: 'var(--f-sans)', fontSize: 12, color: 'var(--c-fg)', fontWeight: 500, lineHeight: 1.4 }}>
                      {f.title}
                    </div>
                    <div style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', marginTop: 3 }}>
                      {fmtDate(f.created_at)}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Main ────────────────────────────────────────────────────────── */
export default function InventoryClient({
  snapshots,
  findings,
}: {
  snapshots: Snapshot[]
  findings: Finding[]
}) {
  const [tab, setTab] = useState<Tab>('users')
  const [selected, setSelected] = useState<DrawerItem | null>(null)

  const allUsers    = snapshots.flatMap(s => (s.users    ?? []).map(u => ({ ...u, _snap: s })))
  const allRoles    = snapshots.flatMap(s => (s.roles    ?? []).map(r => ({ ...r, _snap: s })))
  const allPolicies = snapshots.flatMap(s => (s.policies ?? []).map(p => ({ ...p, _snap: s })))
  const allGroups   = snapshots.flatMap(s => (s.groups   ?? []).map(g => ({ ...g, _snap: s })))

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'users',    label: 'Users',    count: allUsers.length },
    { id: 'roles',    label: 'Roles',    count: allRoles.length },
    { id: 'policies', label: 'Policies', count: allPolicies.length },
    { id: 'groups',   label: 'Groups',   count: allGroups.length },
  ]

  function findingCount(arn: string, name: string): number {
    return relatedFindings(arn, name, findings).length
  }

  function FindingsDot({ count }: { count: number }) {
    if (count === 0) return <span style={{ color: 'var(--c-fg-4)', fontSize: 10 }}>—</span>
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 5, height: 5, background: 'var(--c-crit)', flexShrink: 0, display: 'inline-block' }}/>
        <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-crit)' }}>{count}</span>
      </span>
    )
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 460px',
      gap: 1,
      background: 'var(--c-line)',
      minHeight: 'calc(100vh - 73px)',
    }}>
      {/* ── Left — table + header ── */}
      <div style={{ background: 'var(--c-bg)', display: 'flex', flexDirection: 'column' }}>

        {/* Header strip */}
        <div style={{ background: 'var(--c-bg)', padding: '20px 36px 0', borderBottom: '1px solid var(--c-line)' }}>
          <div className="tx-eye" style={{ marginBottom: 6 }}>03 · Inventory</div>
          <h1 className="tx-serif" style={{ fontSize: 48, marginBottom: 16, color: 'var(--c-fg)', lineHeight: 0.95 }}>
            Catalog of every IAM principal.
          </h1>

          {/* Tab bar */}
          <div style={{ display: 'flex', borderTop: '1px solid var(--c-line)' }}>
            {tabs.map((t, i) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  padding: '10px 22px', border: 'none', cursor: 'pointer',
                  borderRight: i < tabs.length - 1 ? '1px solid var(--c-line)' : 'none',
                  background: tab === t.id ? 'rgba(91,230,255,0.04)' : 'transparent',
                  borderBottom: tab === t.id ? '1px solid var(--c-live)' : '1px solid transparent',
                  fontFamily: 'var(--f-mono)', fontSize: 10.5, letterSpacing: '0.12em',
                  textTransform: 'uppercase', color: tab === t.id ? 'var(--c-live)' : 'var(--c-fg-3)',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                {t.label}
                {t.count > 0 && (
                  <span style={{ fontSize: 9.5, color: tab === t.id ? 'var(--c-live)' : 'var(--c-fg-4)' }}>
                    ({t.count})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {snapshots.length === 0 ? (
            <div style={{ padding: '60px 36px', textAlign: 'center', fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-4)', letterSpacing: '0.12em' }}>
              NO INVENTORY DATA · RUN A SCAN TO POPULATE
            </div>
          ) : (
            <>
              {tab === 'users' && (
                <table className="tx-table" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>#</th>
                      <th>User</th>
                      <th style={{ width: 72 }}>MFA</th>
                      <th style={{ width: 48 }}>POL</th>
                      <th style={{ width: 48 }}>GRP</th>
                      <th style={{ width: 100 }}>LAST</th>
                      <th style={{ width: 80 }}>FINDINGS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allUsers.length === 0
                      ? <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--c-fg-4)', padding: 24 }}>No users found</td></tr>
                      : allUsers.map((u, i) => (
                        <tr key={u.arn} onClick={() => setSelected({ type: 'users', data: u })}>
                          <td className="tx-row-num">{i + 1}</td>
                          <td>
                            <div className="ttl">{u.username}</div>
                            <div className="arn">{shortARN(u.arn)}</div>
                          </td>
                          <td>
                            <span style={{
                              fontFamily: 'var(--f-mono)', fontSize: 10.5,
                              color: u.has_mfa ? 'var(--c-good)' : 'var(--c-crit)',
                            }}>
                              {u.has_mfa ? '✓ ON' : '✗ OFF'}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11 }}>{u.attached_policies?.length ?? 0}</td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11 }}>{u.groups?.length ?? 0}</td>
                          <td style={{ fontSize: 10.5, color: 'var(--c-fg-3)' }}>{fmtDate(u.password_last_used)}</td>
                          <td><FindingsDot count={findingCount(u.arn, u.username)}/></td>
                        </tr>
                      ))
                    }
                  </tbody>
                </table>
              )}

              {tab === 'roles' && (
                <table className="tx-table" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>#</th>
                      <th>Role</th>
                      <th style={{ width: 160 }}>Trusted By</th>
                      <th style={{ width: 48 }}>POL</th>
                      <th style={{ width: 100 }}>Last Used</th>
                      <th style={{ width: 80 }}>FINDINGS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allRoles.length === 0
                      ? <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--c-fg-4)', padding: 24 }}>No roles found</td></tr>
                      : allRoles.map((r, i) => (
                        <tr key={r.arn} onClick={() => setSelected({ type: 'roles', data: r })}>
                          <td className="tx-row-num">{i + 1}</td>
                          <td>
                            <div className="ttl" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{r.role_name}</div>
                            <div className="arn">{shortARN(r.arn)}</div>
                          </td>
                          <td style={{ fontSize: 10.5, color: 'var(--c-fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {parseTrustPrincipals(r.trust_policy)}
                          </td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11 }}>{r.attached_policies?.length ?? 0}</td>
                          <td style={{ fontSize: 10.5, color: 'var(--c-fg-3)' }}>{fmtDate(r.last_used)}</td>
                          <td><FindingsDot count={findingCount(r.arn, r.role_name)}/></td>
                        </tr>
                      ))
                    }
                  </tbody>
                </table>
              )}

              {tab === 'policies' && (
                <table className="tx-table" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>#</th>
                      <th>Policy</th>
                      <th>ARN</th>
                      <th style={{ width: 90 }}>Type</th>
                      <th style={{ width: 80 }}>FINDINGS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allPolicies.length === 0
                      ? <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--c-fg-4)', padding: 24 }}>No policies found</td></tr>
                      : allPolicies.map((p, i) => (
                        <tr key={p.arn} onClick={() => setSelected({ type: 'policies', data: p })}>
                          <td className="tx-row-num">{i + 1}</td>
                          <td>
                            <div className="ttl">{p.policy_name}</div>
                          </td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{p.arn}</td>
                          <td>
                            <span style={{
                              fontFamily: 'var(--f-mono)', fontSize: 10, letterSpacing: '0.08em',
                              border: '1px solid var(--c-line-2)', padding: '1px 6px',
                              color: p.is_aws_managed ? 'var(--c-fg-3)' : 'var(--c-live)',
                            }}>
                              {p.is_aws_managed ? 'AWS-MGD' : 'CUST'}
                            </span>
                          </td>
                          <td><FindingsDot count={findingCount(p.arn, p.policy_name)}/></td>
                        </tr>
                      ))
                    }
                  </tbody>
                </table>
              )}

              {tab === 'groups' && (
                <table className="tx-table" style={{ width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}>#</th>
                      <th>Group</th>
                      <th style={{ width: 80 }}>Members</th>
                      <th style={{ width: 48 }}>POL</th>
                      <th style={{ width: 60 }}>INLINE</th>
                      <th style={{ width: 80 }}>FINDINGS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allGroups.length === 0
                      ? <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--c-fg-4)', padding: 24 }}>No groups found</td></tr>
                      : allGroups.map((g, i) => (
                        <tr key={g.arn} onClick={() => setSelected({ type: 'groups', data: g })}>
                          <td className="tx-row-num">{i + 1}</td>
                          <td>
                            <div className="ttl">{g.group_name}</div>
                            <div className="arn">{shortARN(g.arn)}</div>
                          </td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11 }}>{g.members?.length ?? 0}</td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11 }}>{g.attached_policies?.length ?? 0}</td>
                          <td style={{ fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-4)' }}>—</td>
                          <td><FindingsDot count={findingCount(g.arn, g.group_name)}/></td>
                        </tr>
                      ))
                    }
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Right — persistent drawer ── */}
      <Drawer item={selected} findings={findings} onClose={() => setSelected(null)}/>
    </div>
  )
}
