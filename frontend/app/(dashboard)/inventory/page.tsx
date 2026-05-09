import { createClient } from '@/lib/supabase/server'
import InventoryClient from '@/components/dashboard/InventoryClient'

export default async function InventoryPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('org_id')
    .eq('id', user!.id)
    .single()

  const orgId = profile?.org_id ?? ''

  const [snapshotsRes, findingsRes] = await Promise.all([
    supabase
      .from('iam_snapshots')
      .select('*, aws_accounts(account_id, account_alias)')
      .eq('org_id', orgId)
      .order('scanned_at', { ascending: false })
      .limit(20),
    supabase
      .from('findings')
      .select('id, type, severity, title, description, resource, status, created_at')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false }),
  ])

  // Deduplicate — keep latest snapshot per account
  const seen = new Set<string>()
  const latest = (snapshotsRes.data ?? []).filter(s => {
    if (seen.has(s.account_id)) return false
    seen.add(s.account_id)
    return true
  })

  const findings = findingsRes.data ?? []

  const totalUsers    = latest.reduce((n, s) => n + (s.users?.length    ?? 0), 0)
  const totalRoles    = latest.reduce((n, s) => n + (s.roles?.length    ?? 0), 0)
  const totalPolicies = latest.reduce((n, s) => n + (s.policies?.length ?? 0), 0)
  const totalGroups   = latest.reduce((n, s) => n + (s.groups?.length   ?? 0), 0)

  return (
    <InventoryClient snapshots={latest} findings={findings} />
  )
}
