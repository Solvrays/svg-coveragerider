import { NextRequest, NextResponse } from 'next/server';
import { getPolicy, getPolicyEventsByPolicyId } from '@/lib/services/mockDataService';

type RouteParams = { params: Promise<{ id: string }> };

/** GET /api/policies/[id]/events — this policy's lifecycle events, newest first. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const policy = getPolicy(id);
    if (!policy) {
      return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    }
    const data = getPolicyEventsByPolicyId(policy.id);
    return NextResponse.json({ data, total: data.length });
  } catch (error) {
    console.error('GET /api/policies/[id]/events failed:', error);
    return NextResponse.json({ error: 'Failed to fetch policy events' }, { status: 500 });
  }
}
