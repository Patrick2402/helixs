import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import CommandBar from '@/components/chrome/CommandBar'
import Rail from '@/components/chrome/Rail'
import StatusBar from '@/components/chrome/StatusBar'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles').select('org_id').eq('id', user.id).single()
  const orgId = profile?.org_id ?? ''

  const [{ data: findings }, { data: accounts }] = await Promise.all([
    supabase.from('findings')
      .select('severity, status')
      .eq('org_id', orgId)
      .eq('status', 'open'),
    supabase.from('aws_accounts')
      .select('id, last_scanned_at')
      .eq('org_id', orgId),
  ])

  const openCount  = findings?.length ?? 0
  const critCount  = findings?.filter(f => f.severity === 'CRITICAL').length ?? 0
  const highCount  = findings?.filter(f => f.severity === 'HIGH').length ?? 0
  const acctTotal  = accounts?.length ?? 0
  const acctScan   = accounts?.filter(a => a.last_scanned_at).length ?? 0

  return (
    <div className="tx-app">
      <CommandBar/>
      <div className="tx-work">
        <Rail/>
        <div className="tx-canvas">
          <div className="tx-grid-bg"/>
          <div style={{ position: 'relative', zIndex: 1 }}>
            {children}
          </div>
        </div>
      </div>
      <StatusBar
        openCount={openCount}
        critCount={critCount}
        highCount={highCount}
        acctTotal={acctTotal}
        acctScan={acctScan}
        userEmail={user.email ?? ''}
      />
    </div>
  )
}
