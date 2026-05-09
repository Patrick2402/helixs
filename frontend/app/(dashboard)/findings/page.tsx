import { createClient } from '@/lib/supabase/server'
import FindingsClient from '@/components/dashboard/FindingsClient'

export default async function FindingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('org_id')
    .eq('id', user!.id)
    .single()

  const orgId = profile?.org_id ?? ''

  const [{ data: findings }, { data: accounts }] = await Promise.all([
    supabase.from('findings').select('*, aws_accounts(account_id, account_alias)').eq('org_id', orgId).order('created_at', { ascending: false }),
    supabase.from('aws_accounts').select('id, account_id, account_alias').eq('org_id', orgId),
  ])

  const total = findings?.length ?? 0
  const open  = findings?.filter(f => f.status === 'open').length ?? 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header strip */}
      <div style={{
        padding: '20px 28px 14px',
        borderBottom: '1px solid var(--c-line)',
        background: 'var(--c-bg-2)',
      }}>
        <div className="tx-eye" style={{ marginBottom: 6 }}>02 · Findings</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
          <h1 className="tx-serif" style={{ fontSize: 36, color: 'var(--c-fg)', lineHeight: 1 }}>
            IAM Security Findings
          </h1>
          <span style={{ fontFamily: 'var(--f-mono)', fontSize: 11, color: 'var(--c-fg-3)', letterSpacing: '0.08em' }}>
            {total} total · <span style={{ color: open > 0 ? 'var(--c-crit)' : 'var(--c-good)' }}>{open} open</span>
          </span>
        </div>
      </div>

      <FindingsClient findings={findings ?? []} accounts={accounts ?? []} />
    </div>
  )
}
