import { NextResponse } from 'next/server'
import { getProviderLeads } from '@/lib/queries'
import { isServiceName } from '@/lib/rules'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const providerId = Number(id)
  if (!Number.isInteger(providerId) || providerId <= 0) {
    return NextResponse.json({ error: 'Invalid provider id' }, { status: 400 })
  }
  const sp = new URL(request.url).searchParams
  const service = sp.get('service') ?? ''
  const search = (sp.get('search') ?? '').trim().slice(0, 100)
  const page = Math.max(Number.parseInt(sp.get('page') ?? '1', 10) || 1, 1)
  const pageSize = Math.min(Math.max(Number.parseInt(sp.get('pageSize') ?? '5', 10) || 5, 1), 50)

  try {
    const result = await getProviderLeads(providerId, {
      search: search || undefined,
      service: isServiceName(service) ? service : undefined,
      page,
      pageSize,
    })
    return NextResponse.json(result)
  } catch (error) {
    console.error('Provider leads failed', error)
    return NextResponse.json({ error: 'Could not load leads' }, { status: 500 })
  }
}
