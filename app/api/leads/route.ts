import { NextResponse } from 'next/server'
import { createLead, DuplicateLeadError } from '@/lib/distribution'
import { leadInputSchema } from '@/lib/validation'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const parsed = leadInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please fix the highlighted fields.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    )
  }

  try {
    const { lead, allocation } = await createLead(parsed.data)
    return NextResponse.json(
      {
        leadId: lead.id,
        status: allocation.status,
        providerIds: allocation.status === 'allocated' ? allocation.providerIds : [],
        pendingReason: allocation.status === 'pending_allocation' ? allocation.reason : null,
      },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof DuplicateLeadError) {
      return NextResponse.json({ error: error.message, code: 'DUPLICATE_LEAD' }, { status: 409 })
    }
    console.error('Lead creation failed', error)
    return NextResponse.json({ error: 'Could not save your enquiry. Please try again.' }, { status: 500 })
  }
}
