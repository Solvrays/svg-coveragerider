import { NextRequest, NextResponse } from 'next/server';
import { getPolicyEvents } from '@/lib/services/mockDataService';
import { PolicyEventDeliveryStatus } from '@/lib/types';

const DELIVERY_STATUSES: PolicyEventDeliveryStatus[] = ['pending', 'delivered', 'failed'];

/** GET /api/events?status=pending|delivered|failed&eventType= — all events, newest first. */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const eventType = searchParams.get('eventType');

    let data = getPolicyEvents();

    if (status) {
      if (!DELIVERY_STATUSES.includes(status as PolicyEventDeliveryStatus)) {
        return NextResponse.json(
          { error: `Invalid status. Expected one of ${DELIVERY_STATUSES.join(', ')}` },
          { status: 400 }
        );
      }
      data = data.filter(e => e.deliveryStatus === status);
    }
    if (eventType) {
      data = data.filter(e => e.eventType === eventType);
    }

    return NextResponse.json({ data, total: data.length });
  } catch (error) {
    console.error('GET /api/events failed:', error);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
  }
}
