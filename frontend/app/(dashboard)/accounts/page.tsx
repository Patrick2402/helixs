import { createClient } from '@/lib/supabase/server'
import AccountsClient from '@/components/dashboard/AccountsClient'

export default async function AccountsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('org_id')
    .eq('id', user!.id)
    .single()

  const { data: accounts } = await supabase
    .from('aws_accounts')
    .select('*')
    .eq('org_id', profile?.org_id ?? '')
    .order('created_at', { ascending: false })

  return (
    <div style={{ position: 'relative', maxWidth: 1180, padding: '36px 56px' }}>

      <div className="tx-eye" style={{ marginBottom: 8 }}>04 · Accounts</div>

      <h1 className="tx-serif" style={{ fontSize: 56, color: 'var(--c-fg)', lineHeight: 0.92, marginBottom: 14 }}>
        Connect AWS accounts via cross-account role assumption.
      </h1>

      <p style={{
        fontFamily: 'var(--f-mono)', fontSize: 12, color: 'var(--c-fg-3)',
        letterSpacing: '0.04em', lineHeight: 1.6,
      }}>
        Helixs uses STS::AssumeRole with an externalId. Read-only managed policies — never write.
      </p>

      <AccountsClient accounts={accounts ?? []} orgId={profile?.org_id ?? ''} />
    </div>
  )
}
