import { NextRequest, NextResponse } from 'next/server';
import { getPolicyEvent } from '@/lib/services/mockDataService';
import { publishPolicyEvent } from '@/lib/services/eventPublisher';

type RouteParams = { params: Promise<{ id: string }> };

/** POST /api/events/[id]/redeliver — re-POST one event to the webhook. */
export async function POST(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const event = getPolicyEvent(id);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    const data = await publishPolicyEvent(event);
    return NextResponse.json({ data });
  } catch (error) {
    console.error('POST /api/events/[id]/redeliver failed:', error);
    return NextResponse.json({ error: 'Failed to redeliver event' }, { status: 500 });
  }
}
