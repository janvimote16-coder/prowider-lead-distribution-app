import { NextResponse } from 'next/server'
import { getProvidersOverview, getSystemStats } from '@/lib/queries'
import { isServiceName } from '@/lib/rules'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const service = new URL(request.url).searchParams.get('service') ?? ''
  try {
    const [providers, stats] = await Promise.all([
      getProvidersOverview(isServiceName(service) ? service : undefined),
      getSystemStats(),
    ])
    return NextResponse.json({ providers, stats })
  } catch (error) {
    console.error('Providers overview failed', error)
    return NextResponse.json({ error: 'Could not load providers' }, { status: 500 })
  }
}
