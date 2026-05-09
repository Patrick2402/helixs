'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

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

const SEV_CLASS: Record<string, string> = {
  CRITICAL: 'crit', HIGH: 'high', MEDIUM: 'med', LOW: 'low',
}
const SEV_COL: Record<string, string> = {
  CRITICAL: 'var(--c-crit)', HIGH: 'var(--c-high)', MEDIUM: 'var(--c-med)', LOW: 'var(--c-low)',
}

const TYPE_LABELS: Record<string, string> = {
  PRIV_ESC:        'Privilege Escalation',
  OVERPERMISSIVE:  'Overpermissive',
  MISSING_MFA:     'Missing MFA',
  UNUSED_RESOURCE: 'Unused Resource',
  CRED:            'Credentials',
  HYGIENE:         'Hygiene',
}

function fmtDate(d: string | null | undefined) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function getResourceSegment(resource: string | null): string {
  if (!resource) return 'resource'
  const last = resource.split('/').pop() ?? resource.split(':').pop() ?? resource
  return last || resource
}

type ChainStep = { eyebrow: string; value: string; detail: string }
function getChain(finding: Finding): ChainStep[] {
  const res = getResourceSegment(finding.resource)
  if (finding.type === 'MISSING_MFA') {
    return [
      { eyebrow: 'Compromise', value: 'User without MFA', detail: 'Console access at risk' },
      { eyebrow: 'Escalate',   value: 'Any action as user', detail: 'No 2nd factor required' },
      { eyebrow: 'Effect',     value: 'Full user permissions', detail: 'Unrestricted by MFA policy' },
    ]
  }
  if (finding.type === 'PRIV_ESC') {
    return [
      { eyebrow: 'Compromise', value: 'Initial access point', detail: 'Low-privilege entry' },
      { eyebrow: 'Inherit',    value: 'Escalate via PassRole', detail: 'Assume higher-privilege role' },
      { eyebrow: 'Effect',     value: '* on all resources', detail: 'Account-level blast radius' },
    ]
  }
  if (finding.type === 'OVERPERMISSIVE') {
    return [
      { eyebrow: 'Exposure',  value: res, detail: 'Broad permissions granted' },
      { eyebrow: 'Risk',      value: 'Lateral movement', detail: 'Over-permissioned principal' },
      { eyebrow: 'Effect',    value: 'Data exfiltration', detail: 'Unrestricted service access' },
    ]
  }
  return [
    { eyebrow: 'Detection', value: res, detail: finding.type },
    { eyebrow: 'Risk',      value: 'Security posture gap', detail: 'Manual review required' },
    { eyebrow: 'Effect',    value: 'Compliance failure', detail: 'Remediate immediately' },
  ]
}

type RemStep = { num: number; desc: string; cmd?: string }
function getRemediation(finding: Finding): RemStep[] {
  if (finding.type === 'MISSING_MFA') {
    return [
      { num: 1, desc: 'Navigate to IAM console and locate the user principal.' },
      { num: 2, desc: 'Enable virtual or hardware MFA for the user.', cmd: 'aws iam enable-mfa-device --user-name <user> --serial-number <arn> --authentication-code1 <c1> --authentication-code2 <c2>' },
      { num: 3, desc: 'Apply an IAM condition denying actions without MFA.', cmd: '{ "Effect": "Deny", "Action": "*", "Resource": "*", "Condition": { "BoolIfExists": { "aws:MultiFactorAuthPresent": "false" } } }' },
    ]
  }
  if (finding.type === 'PRIV_ESC') {
    return [
      { num: 1, desc: 'Identify the PassRole or iam:CreatePolicyVersion permission chain.' },
      { num: 2, desc: 'Restrict PassRole to specific target roles only.', cmd: 'aws iam put-role-policy --role-name <role> --policy-name restrict-passrole --policy-document file://policy.json' },
      { num: 3, desc: 'Enable IAM Access Analyzer to continuously detect privilege escalation paths.' },
    ]
  }
  return [
    { num: 1, desc: 'Review the affected resource and attached permissions.' },
    { num: 2, desc: 'Apply least-privilege principle — remove unused actions.', cmd: 'aws iam simulate-principal-policy --policy-source-arn <arn> --action-names <actions>' },
    { num: 3, desc: 'Re-scan to verify remediation.' },
  ]
}

/* ── Status row ── */
function StatusRow({
  s, active, updating, onClick,
}: { s: string; active: boolean; updating: boolean; onClick: () => void }) {
  const styles: Record<string, { col: string; bg: string; border: string }> = {
    open:       { col: 'var(--c-crit)', bg: 'rgba(255,56,89,0.06)',   border: 'var(--c-crit)' },
    resolved:   { col: 'var(--c-good)', bg: 'rgba(63,219,137,0.06)',  border: 'var(--c-good)' },
    suppressed: { col: 'var(--c-fg-3)', bg: 'rgba(255,255,255,0.02)', border: 'var(--c-line-2)' },
  }
  const st = styles[s] ?? styles.open
  return (
    <button
      onClick={onClick}
      disabled={active || updating}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%',
        padding: '10px 14px', border: `1px solid ${active ? st.border : 'var(--c-line)'}`,
        background: active ? st.bg : 'transparent', cursor: active ? 'default' : 'pointer',
        color: active ? st.col : 'var(--c-fg-3)', fontFamily: 'var(--f-mono)',
        fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase',
        opacity: updating && !active ? 0.4 : 1,
        boxShadow: active ? `inset 2px 0 0 ${st.border}` : undefined,
        transition: 'all 100ms',
      }}
    >
      <span style={{
        width: 6, height: 6, background: active ? st.col : 'var(--c-fg-4)',
        flexShrink: 0,
        boxShadow: active ? `0 0 8px ${st.col}` : undefined,
      }}/>
      {s}
      {active && (
        <span style={{ marginLeft: 'auto', fontSize: 9, color: st.col, letterSpacing: '0.14em' }}>CURRENT</span>
      )}
    </button>
  )
}

/* ── Main ── */
export default function FindingDetailClient({ finding: initial }: { finding: Finding }) {
  const [status, setStatus]     = useState(initial.status)
  const [updating, setUpdating] = useState(false)
  const router = useRouter()

  const sc  = SEV_CLASS[initial.severity] ?? 'none'
  const col = SEV_COL[initial.severity] ?? 'var(--c-fg-3)'
  const chain = getChain(initial)
  const remediation = getRemediation(initial)
  const resSegment  = getResourceSegment(initial.resource)

  async function updateStatus(newStatus: string) {
    if (newStatus === status || updating) return
    setUpdating(true)
    const supabase = createClient()
    await supabase.from('findings').update({ status: newStatus }).eq('id', initial.id)
    setStatus(newStatus)
    setUpdating(false)
    router.refresh()
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 380px',
      gap: 1,
      background: 'var(--c-line)',
      minHeight: 'calc(100vh - 73px)',
    }}>

      {/* ── Main column ── */}
      <div style={{ background: 'var(--c-bg)', display: 'flex', flexDirection: 'column' }}>

        {/* Breadcrumb strip */}
        <div style={{
          padding: '14px 36px', borderBottom: '1px solid var(--c-line)',
          background: 'var(--c-bg-2)', display: 'flex', alignItems: 'center', gap: 16,
        }}>
          <button
            onClick={() => router.back()}
            className="tx-btn sm"
            style={{ fontSize: 10.5, padding: '4px 10px' }}
          >
            ← BACK
          </button>
          <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-3)', letterSpacing: '0.12em' }}>
            ANALYSIS / FINDINGS /{' '}
            <span style={{ color: 'var(--c-fg)' }}>{initial.id.slice(0, 8).toUpperCase()}</span>
          </span>
          <span style={{ marginLeft: 'auto', fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-4)', letterSpacing: '0.08em' }}>
            {'< prev   next >'}
          </span>
        </div>

        {/* Content */}
        <div style={{ padding: '40px 56px 60px', position: 'relative', flex: 1 }}>

          {/* Corner coordinates */}
          <span className="tx-coord" style={{ top: 16, left: 36, fontSize: 9.5 }}>01 / 14</span>
          <span className="tx-coord" style={{ top: 16, right: 36, fontSize: 9.5 }}>
            CASE · F-{initial.id.slice(0, 4).toUpperCase()}-{initial.severity.slice(0, 4).toUpperCase()}
          </span>

          {/* Tag triad */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 28, marginTop: 8 }}>
            <span className={`tx-tag ${sc}${(sc === 'crit' || sc === 'high') ? ' glow' : ''}`}>
              {initial.severity}
            </span>
            <span className={`tx-stat ${status}`}>{status}</span>
            <span style={{
              fontFamily: 'var(--f-mono)', fontSize: 10, border: '1px solid var(--c-line-2)',
              padding: '2px 8px', color: 'var(--c-fg-3)', letterSpacing: '0.10em', textTransform: 'uppercase',
            }}>
              {TYPE_LABELS[initial.type] ?? initial.type}
            </span>
          </div>

          {/* Title */}
          <h1 className="tx-serif" style={{ fontSize: 64, lineHeight: 0.92, marginBottom: 24, color: 'var(--c-fg)' }}>
            {initial.type === 'PRIV_ESC'
              ? <>Direct attachment of <span style={{ color: col }}>{resSegment}</span> grants elevated access.</>
              : initial.type === 'MISSING_MFA'
              ? <>Principal <span style={{ color: col, fontFamily: 'var(--f-mono)', fontSize: 48 }}>{resSegment}</span> lacks multi-factor auth.</>
              : initial.type === 'OVERPERMISSIVE'
              ? <>Resource <span style={{ color: col, fontFamily: 'var(--f-mono)', fontSize: 48 }}>{resSegment}</span> is over-permissioned.</>
              : <>{initial.title.split(' ').slice(0, 6).join(' ')} <span style={{ color: col }}>{resSegment}</span>.</>
            }
          </h1>

          {/* Description */}
          {initial.description && (
            <p style={{
              fontFamily: 'var(--f-sans)', fontSize: 14, color: 'var(--c-fg-2)',
              lineHeight: 1.7, maxWidth: 720, marginBottom: 40,
            }}>
              {initial.description}
            </p>
          )}

          {/* Attack chain */}
          <div style={{ marginBottom: 40 }}>
            <div className="tx-eye" style={{ marginBottom: 14 }}>Attack Chain</div>
            <div style={{ display: 'flex', alignItems: 'stretch', gap: 0 }}>
              {chain.map((step, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'stretch' }}>
                  <div style={{
                    border: '1px solid var(--c-line-2)',
                    padding: '14px 18px', minWidth: 180, position: 'relative',
                    background: 'var(--c-bg-2)',
                  }}>
                    <span className="tx-tag crit" style={{
                      position: 'absolute', top: -10, left: 12,
                      fontSize: 8.5, padding: '1px 5px',
                    }}>
                      {i + 1}
                    </span>
                    <div className="tx-eye" style={{ marginBottom: 6, marginTop: 4 }}>{step.eyebrow}</div>
                    <div style={{ fontFamily: 'var(--f-mono)', fontSize: 12, color: 'var(--c-fg)', marginBottom: 4, fontWeight: 500 }}>
                      {step.value}
                    </div>
                    <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-3)' }}>
                      {step.detail}
                    </div>
                  </div>
                  {i < chain.length - 1 && (
                    <div style={{
                      display: 'flex', alignItems: 'center', padding: '0 4px',
                      color: 'var(--c-crit)', fontFamily: 'var(--f-mono)', fontSize: 16, fontWeight: 700,
                    }}>
                      →
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Remediation */}
          <div>
            <div className="tx-eye" style={{ marginBottom: 16 }}>Remediation</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {remediation.map(step => (
                <div key={step.num} style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
                  <span className="tx-num" style={{ fontSize: 28, color: 'var(--c-amber)', lineHeight: 1, flexShrink: 0, minWidth: 28, textAlign: 'right' }}>
                    {step.num}
                  </span>
                  <div>
                    <div style={{ fontFamily: 'var(--f-sans)', fontSize: 13, color: 'var(--c-fg-2)', lineHeight: 1.6, marginBottom: step.cmd ? 8 : 0 }}>
                      {step.desc}
                    </div>
                    {step.cmd && (
                      <pre style={{
                        fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-live)',
                        background: 'var(--c-bg-2)', border: '1px solid var(--c-line-2)',
                        padding: '10px 14px', lineHeight: 1.6, overflowX: 'auto',
                        whiteSpace: 'pre-wrap', wordBreak: 'break-all',
                      }}>
                        {step.cmd}
                      </pre>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Metadata column ── */}
      <div style={{ background: 'var(--c-bg)', borderLeft: '1px solid var(--c-line)', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div style={{
          padding: '14px 20px', borderBottom: '1px solid var(--c-line)',
          background: 'var(--c-bg-2)', fontFamily: 'var(--f-mono)', fontSize: 10.5,
          color: 'var(--c-fg-3)', letterSpacing: '0.12em', textTransform: 'uppercase',
        }}>
          META · {initial.id.slice(0, 8).toUpperCase()}
        </div>

        <div style={{ padding: '20px', flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 0 }}>

          {/* ID block */}
          <div style={{ marginBottom: 24 }}>
            <div className="tx-eye" style={{ marginBottom: 6 }}>Finding ID</div>
            <div style={{ fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-3)', wordBreak: 'break-all', lineHeight: 1.6 }}>
              {initial.id}
            </div>
          </div>

          {/* Status selector */}
          <div style={{ marginBottom: 24 }}>
            <div className="tx-eye" style={{ marginBottom: 8 }}>Status</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(['open', 'resolved', 'suppressed'] as const).map(s => (
                <StatusRow key={s} s={s} active={status === s} updating={updating} onClick={() => updateStatus(s)}/>
              ))}
            </div>
          </div>

          {/* Metadata grid */}
          <div style={{ marginBottom: 24 }}>
            <div className="tx-eye" style={{ marginBottom: 10 }}>Details</div>
            <div style={{ display: 'grid', gridTemplateColumns: '78px 1fr', gap: '6px 12px', alignItems: 'baseline' }}>
              {[
                initial.resource && ['ARN', initial.resource],
                ['Type', TYPE_LABELS[initial.type] ?? initial.type],
                initial.aws_accounts && ['Account', initial.aws_accounts.account_alias ?? initial.aws_accounts.account_id],
                ['First seen', fmtDate(initial.created_at)],
                ['Detected', fmtDate(initial.created_at)],
              ].filter(Boolean).map(row => {
                const [label, value] = row as [string, string]
                return [
                  <span key={`l-${label}`} style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                    {label}
                  </span>,
                  <span key={`v-${label}`} style={{
                    fontFamily: label === 'ARN' ? 'var(--f-mono)' : 'var(--f-sans)',
                    fontSize: label === 'ARN' ? 10.5 : 12,
                    color: 'var(--c-fg-2)', wordBreak: 'break-all', lineHeight: 1.5,
                  }}>
                    {value}
                  </span>,
                ]
              })}
            </div>
          </div>

          {/* Related panel */}
          <div>
            <div className="tx-eye" style={{ marginBottom: 8 }}>Related</div>
            <div style={{
              border: '1px solid var(--c-line)', padding: '10px 12px',
              fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-3)', lineHeight: 1.6,
            }}>
              <div style={{ color: 'var(--c-fg-4)', marginBottom: 4, fontSize: 9.5, letterSpacing: '0.10em' }}>
                {initial.id.slice(0, 8).toUpperCase()}
              </div>
              <div style={{ color: 'var(--c-fg-2)', fontSize: 11 }}>{initial.title}</div>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
