import { createClient } from '@/lib/supabase/server'

/* ── Score / tier ─────────────────────────────────────────────────── */
function calcScore(crit: number, high: number, med: number, low: number): number {
  return Math.max(0, Math.min(100, 100 - crit * 20 - high * 8 - med * 3 - low * 1))
}

type TierSev = 'good' | 'med' | 'high' | 'crit'
function getTier(score: number): { label: string; sev: TierSev } {
  if (score >= 80) return { label: 'SECURE',      sev: 'good' }
  if (score >= 60) return { label: 'ELEVATED',    sev: 'med' }
  if (score >= 40) return { label: 'HIGH RISK',   sev: 'high' }
  return             { label: 'CRITICAL RISK', sev: 'crit' }
}

/* ── EscalationGraph ──────────────────────────────────────────────── */
type GraphNode = { id: string; x: number; y: number; label: string; type: string; sev: string }
type GraphEdge = [string, string, string]

const SEV_COLOR: Record<string, string> = {
  crit: 'var(--c-crit)', high: 'var(--c-high)', med: 'var(--c-med)',
  low: 'var(--c-low)', good: 'var(--c-good)',
}

function EscalationGraph({ nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] }) {
  if (nodes.length === 0) {
    return (
      <div style={{
        height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: 10,
      }}>
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" opacity={0.25}>
          <circle cx="20" cy="20" r="18" stroke="var(--c-fg-3)" strokeWidth="1"/>
          <path d="M14 20h12M20 14v12" stroke="var(--c-fg-3)" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-fg-4)', letterSpacing: '0.12em', textAlign: 'center', maxWidth: 220, lineHeight: 1.6 }}>
          SCAN ACCOUNTS TO TRACE PRIVILEGE ESCALATION PATHS
        </span>
      </div>
    )
  }

  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  const vbW = 560
  const vbH = 200

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${vbW} ${vbH}`} style={{ display: 'block' }}>
      <defs>
        {['crit','high','med','low','good'].map(s => (
          <marker key={s} id={`arr-${s}`} markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill={SEV_COLOR[s] ?? 'var(--c-fg-3)'} opacity="0.8"/>
          </marker>
        ))}
      </defs>

      {edges.map(([from, to, sev], i) => {
        const a = nodeMap.get(from)
        const b = nodeMap.get(to)
        if (!a || !b) return null
        const col = SEV_COLOR[sev] ?? 'var(--c-fg-3)'
        return (
          <line key={i}
            x1={a.x + 54} y1={a.y + 16}
            x2={b.x - 4}  y2={b.y + 16}
            stroke={col} strokeOpacity="0.6" strokeWidth="1"
            strokeDasharray={sev === 'crit' ? '0' : '4 3'}
            markerEnd={`url(#arr-${sev})`}
          />
        )
      })}

      {nodes.map(n => {
        const col = SEV_COLOR[n.sev] ?? 'var(--c-fg-3)'
        const typeLabel = n.type === 'USER' ? 'USER' : n.type === 'POL' ? 'POLICY' : 'EFFECT'
        return (
          <g key={n.id} transform={`translate(${n.x},${n.y})`}>
            <rect width="108" height="32" fill="var(--c-bg-2)" stroke={col} strokeWidth="1" strokeOpacity="0.6"/>
            <rect width="2" height="32" fill={col} opacity="0.8"/>
            <text x="10" y="12" fill={col} fontFamily="var(--f-mono)" fontSize="7.5" letterSpacing="0.18em" textAnchor="start" opacity="0.7">{typeLabel}</text>
            <text x="10" y="24" fill="var(--c-fg-2)" fontFamily="var(--f-mono)" fontSize="9" letterSpacing="0.04em" textAnchor="start"
              style={{ overflow: 'hidden' }}>
              {n.label.length > 16 ? n.label.slice(0, 15) + '…' : n.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* ── Page ─────────────────────────────────────────────────────────── */
export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('org_id, full_name')
    .eq('id', user!.id)
    .single()

  const orgId = profile?.org_id ?? ''

  const [{ data: allFindings }, { data: snapshots }, { data: accounts }] = await Promise.all([
    supabase
      .from('findings')
      .select('id, type, severity, title, resource, status, created_at, aws_accounts(account_id, account_alias)')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('iam_snapshots')
      .select('*, aws_accounts(account_id, account_alias)')
      .eq('org_id', orgId)
      .order('scanned_at', { ascending: false })
      .limit(10),
    supabase
      .from('aws_accounts')
      .select('id, account_id, account_alias, last_scanned_at')
      .eq('org_id', orgId),
  ])

  const openFindings = (allFindings ?? []).filter(f => f.status === 'open')
  const openCount  = openFindings.length
  const critCount  = openFindings.filter(f => f.severity === 'CRITICAL').length
  const highCount  = openFindings.filter(f => f.severity === 'HIGH').length
  const medCount   = openFindings.filter(f => f.severity === 'MEDIUM').length
  const lowCount   = openFindings.filter(f => f.severity === 'LOW').length

  const score = calcScore(critCount, highCount, medCount, lowCount)
  const { label: tier, sev: tierSev } = getTier(score)

  // Trend bars — static 13-day + today
  const trendBars = [42, 48, 51, 55, 52, 58, 60, 54, 56, 62, 65, 62, 66, score]

  // Build graph from snapshots — deduplicate by account
  const seen = new Set<string>()
  const latestSnaps = (snapshots ?? []).filter(s => {
    if (seen.has(s.account_id)) return false
    seen.add(s.account_id)
    return true
  })

  let graphNodes: GraphNode[] = []
  let graphEdges: GraphEdge[] = []

  if (latestSnaps.length > 0) {
    const snap = latestSnaps[0]
    const users = (snap.users ?? []).slice(0, 3)
    let nx = 30
    for (const u of users) {
      const uid = `u-${u.username}`
      graphNodes.push({ id: uid, x: nx, y: 40, label: u.username, type: 'USER', sev: 'low' })
      const policies = (u.attached_policies ?? []).slice(0, 2)
      for (const pol of policies) {
        const polName = pol.split('/').pop() ?? pol
        const isAdmin = polName.includes('AdministratorAccess')
        const pid = `p-${polName}-${uid}`
        const px = nx + 140
        const py = graphNodes.find(n => n.id === pid)?.y ?? (graphNodes.filter(n => n.type === 'POL').length * 50 + 40)
        if (!graphNodes.find(n => n.id === pid)) {
          graphNodes.push({ id: pid, x: px, y: py, label: polName, type: 'POL', sev: isAdmin ? 'crit' : 'med' })
          graphEdges.push([uid, pid, isAdmin ? 'crit' : 'med'])
        } else {
          graphEdges.push([uid, pid, isAdmin ? 'crit' : 'med'])
        }
        if (isAdmin) {
          const eid = `eff-${uid}`
          if (!graphNodes.find(n => n.id === eid)) {
            graphNodes.push({ id: eid, x: px + 140, y: py, label: 'EFFECTIVE: *', type: 'EFF', sev: 'crit' })
            graphEdges.push([pid, eid, 'crit'])
          }
        }
      }
      nx += 20
    }
  }

  // Fallback demo if no real data
  if (graphNodes.length === 0) {
    graphNodes = [
      { id: 'u1', x: 30,  y: 84, label: 'user/principal',     type: 'USER', sev: 'crit' },
      { id: 'p1', x: 220, y: 84, label: 'AdministratorAccess', type: 'POL',  sev: 'crit' },
      { id: 'a',  x: 410, y: 84, label: 'EFFECTIVE: *',        type: 'EFF',  sev: 'crit' },
    ]
    graphEdges = [['u1', 'p1', 'crit'], ['p1', 'a', 'crit']]
  }

  const recentFindings = (allFindings ?? []).slice(0, 8)

  // Severity display utils
  const sevClass = (s: string) => {
    const map: Record<string, string> = { CRITICAL: 'crit', HIGH: 'high', MEDIUM: 'med', LOW: 'low' }
    return map[s] ?? 'none'
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '380px 1fr 360px',
      gap: 1,
      background: 'var(--c-line)',
      minHeight: 'calc(100vh - 73px)',
    }}>

      {/* ── LEFT COLUMN ── */}
      <div style={{ background: 'var(--c-bg)', display: 'flex', flexDirection: 'column' }}>
        <div className="tx-panel" style={{ flex: 1, border: 'none', borderRight: '1px solid var(--c-line)' }}>
          <div className="tx-panel-head">
            <span className="id">R-001</span>
            <span>Posture · Live</span>
            <span className="live" style={{ marginLeft: 'auto' }}>
              <span className="tx-pulse" style={{ width: 6, height: 6 }}/>
              LIVE
            </span>
          </div>
          <div style={{ padding: '32px 28px' }}>
            <div className="tx-eye" style={{ marginBottom: 6 }}>Risk Index</div>
            <div style={{ fontFamily: 'var(--f-display)', fontSize: 13, fontStyle: 'italic', color: 'var(--c-fg-3)', marginBottom: 20, fontWeight: 400 }}>
              where the account stands, today.
            </div>

            {/* Score number */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginBottom: 16 }}>
              <span className="tx-num" style={{ fontSize: 180, color: 'var(--c-amber)', lineHeight: 0.82 }}>
                {score}
              </span>
              <span style={{ fontFamily: 'var(--f-mono)', fontSize: 18, color: 'var(--c-fg-3)', marginBottom: 8 }}>/100</span>
            </div>

            {/* Tier tag */}
            <div style={{ marginBottom: 16 }}>
              <span className={`tx-tag ${tierSev}${(tierSev === 'crit' || tierSev === 'high') ? ' glow' : ''}`}>
                {tier}
              </span>
            </div>

            {/* Summary */}
            <div style={{ fontFamily: 'var(--f-mono)', fontSize: 11.5, color: 'var(--c-fg-3)', marginBottom: 24, letterSpacing: '0.04em' }}>
              {openCount} open · {critCount} critical, {highCount} high
            </div>

            {/* 14-day trend */}
            <div className="tx-eye" style={{ marginBottom: 10 }}>14-Day Trend</div>
            <svg viewBox="0 0 320 60" width="100%" style={{ display: 'block', marginBottom: 6 }}>
              {trendBars.map((val, i) => {
                const barH = (val / 100) * 50
                const isLast = i === trendBars.length - 1
                return (
                  <rect
                    key={i}
                    x={i * 23}
                    y={60 - barH - 4}
                    width={14}
                    height={barH}
                    fill={isLast ? 'var(--c-amber)' : 'rgba(255,255,255,0.18)'}
                  />
                )
              })}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.08em' }}>
              <span>26 APR</span>
              <span>02 MAY</span>
              <span>09 MAY</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── CENTER COLUMN ── */}
      <div style={{ background: 'var(--c-bg)', display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--c-line)' }}>

        {/* Escalation Graph panel */}
        <div className="tx-panel" style={{ border: 'none', borderBottom: '1px solid var(--c-line)' }}>
          <div className="tx-panel-head">
            <span className="id">G-001</span>
            <span>Privilege Escalation Paths</span>
            <span className="ct">{graphEdges.length} edges</span>
          </div>
          <div style={{ height: 360, padding: 16, position: 'relative' }}>
            <EscalationGraph nodes={graphNodes} edges={graphEdges} />
          </div>
        </div>

        {/* Counters panel */}
        <div className="tx-panel" style={{ border: 'none', flex: 1 }}>
          <div className="tx-panel-head">
            <span className="id">C-001</span>
            <span>Counters</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: 'var(--c-line)', flex: 1 }}>
            {[
              { label: 'Open', value: openCount,           delta: '+0', col: 'var(--c-fg)' },
              { label: 'Critical', value: critCount,        delta: critCount > 0 ? `+${critCount}` : '0', col: 'var(--c-crit)' },
              { label: 'High', value: highCount,            delta: highCount > 0 ? `+${highCount}` : '0', col: 'var(--c-high)' },
              { label: 'Med + Low', value: medCount+lowCount, delta: '0', col: 'var(--c-med)' },
            ].map(({ label, value, delta, col }) => (
              <div key={label} style={{ background: 'var(--c-bg)', padding: '20px 20px 16px' }}>
                <div className="tx-eye" style={{ marginBottom: 8 }}>{label}</div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
                  <span className="tx-num" style={{ fontSize: 64, color: col, lineHeight: 0.88 }}>{value}</span>
                  <span style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-4)', marginBottom: 6, letterSpacing: '0.08em' }}>{delta}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── RIGHT COLUMN ── */}
      <div style={{ background: 'var(--c-bg)', display: 'flex', flexDirection: 'column' }}>
        <div className="tx-panel" style={{ border: 'none', flex: 1 }}>
          <div className="tx-panel-head">
            <span className="id">F-STREAM</span>
            <span>Recent</span>
            <span className="live" style={{ marginLeft: 'auto' }}>
              <span className="tx-pulse" style={{ width: 6, height: 6 }}/>
              LIVE
            </span>
          </div>

          {recentFindings.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-4)', letterSpacing: '0.10em' }}>
              NO FINDINGS · ALL CLEAR
            </div>
          ) : (
            recentFindings.map(f => {
              const isCrit = f.severity === 'CRITICAL'
              return (
                <div
                  key={f.id}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--c-line)',
                    background: isCrit ? 'rgba(255,56,89,0.04)' : 'transparent',
                    boxShadow: isCrit ? 'inset 2px 0 0 var(--c-crit)' : undefined,
                    cursor: 'default',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className={`tx-tag ${sevClass(f.severity)}`} style={{ fontSize: 9.5, padding: '1px 6px' }}>
                      {f.severity}
                    </span>
                    <span style={{ fontFamily: 'var(--f-mono)', fontSize: 9.5, color: 'var(--c-fg-4)', letterSpacing: '0.06em' }}>
                      {new Date(f.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--f-sans)', fontSize: 13, color: 'var(--c-fg)', fontWeight: 500, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.title}
                  </div>
                  {f.resource && (
                    <div style={{ fontFamily: 'var(--f-mono)', fontSize: 10, color: 'var(--c-fg-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.resource}
                    </div>
                  )}
                </div>
              )
            })
          )}

          {(allFindings ?? []).length > 8 && (
            <div style={{ padding: '10px 14px', borderTop: '1px solid var(--c-line)' }}>
              <a href="/findings" style={{ fontFamily: 'var(--f-mono)', fontSize: 10.5, color: 'var(--c-live)', letterSpacing: '0.12em', textDecoration: 'none' }}>
                VIEW ALL {(allFindings ?? []).length} FINDINGS →
              </a>
            </div>
          )}
        </div>
      </div>

    </div>
  )
}
