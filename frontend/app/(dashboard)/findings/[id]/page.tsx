import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import FindingDetailClient from '@/components/dashboard/FindingDetailClient'

export default async function FindingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('org_id')
    .eq('id', user!.id)
    .single()

  const { data: finding } = await supabase
    .from('findings')
    .select('*, aws_accounts(account_id, account_alias)')
    .eq('id', id)
    .eq('org_id', profile?.org_id ?? '')
    .single()

  if (!finding) notFound()

  return (
    <FindingDetailClient finding={finding} />
  )
}
