import { NextRequest, NextResponse } from 'next/server';
import { PolicyLifecycleRequest } from '@/lib/types';
import { applyLifecycleAction, LifecycleError } from '@/lib/services/lifecycleService';
import { LIFECYCLE_ACTIONS } from '@/lib/services/policyLifecycle';

type RouteParams = { params: Promise<{ id: string }> };

/**
 * POST /api/policies/[id]/lifecycle
 * Body: { action, occurredAt?, note?, amount? }
 * Applies the action (validated against current status / type), updates the
 * policy, records a PolicyEvent and publishes it to the webhook.
 * Returns { policy, event }.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => null)) as Partial<PolicyLifecycleRequest> | null;

    if (!body || typeof body.action !== 'string') {
      return NextResponse.json(
        { error: `Missing required field: action (one of ${LIFECYCLE_ACTIONS.map(a => a.action).join(', ')})` },
        { status: 400 }
      );
    }

    const result = await applyLifecycleAction(id, {
      action: body.action,
      occurredAt: body.occurredAt,
      note: body.note,
      amount: body.amount,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof LifecycleError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('POST /api/policies/[id]/lifecycle failed:', error);
    return NextResponse.json({ error: 'Failed to apply lifecycle action' }, { status: 500 });
  }
}
