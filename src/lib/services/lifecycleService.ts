import { FieldChange, Policy, PolicyLifecycleRequest, PolicyLifecycleResult } from '@/lib/types';
import { getPolicy, appendPolicyAudit } from '@/lib/services/mockDataService';
import { emitPolicyEvent } from '@/lib/services/eventPublisher';
import { getLifecycleAction, explainLifecycleRejection } from '@/lib/services/policyLifecycle';

// Server-side application of a lifecycle action: validate the transition,
// mutate the policy (status / statusDate / paymentMonths / notes), write an
// audit entry, then record + publish the corresponding PolicyEvent.

export class LifecycleError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const isoDate = (iso: string): string => iso.slice(0, 10);

export const normalizeOccurredAt = (value: string | undefined): string => {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new LifecycleError(`Invalid occurredAt: ${value}`, 400);
  }
  // Date-only input ("2025-08-01") → keep the calendar day, stamp midnight UTC.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : parsed.toISOString();
};

export const applyLifecycleAction = async (
  policyId: string,
  request: PolicyLifecycleRequest
): Promise<PolicyLifecycleResult> => {
  const existing = getPolicy(policyId);
  if (!existing) {
    throw new LifecycleError('Policy not found', 404);
  }

  const def = getLifecycleAction(request.action);
  if (!def) {
    throw new LifecycleError(`Unknown lifecycle action: ${String(request.action)}`, 400);
  }

  const rejection = explainLifecycleRejection(def, existing);
  if (rejection) {
    throw new LifecycleError(rejection, 409);
  }

  if (request.amount !== undefined && (typeof request.amount !== 'number' || Number.isNaN(request.amount) || request.amount < 0)) {
    throw new LifecycleError('amount must be a non-negative number', 400);
  }

  const occurredAt = normalizeOccurredAt(request.occurredAt);
  const statusDate = isoDate(occurredAt);

  const changes: FieldChange[] = [];
  const next: Policy = { ...existing };

  if (def.toStatus && def.toStatus !== existing.status) {
    changes.push({ field: 'status', oldValue: existing.status, newValue: def.toStatus });
    next.status = def.toStatus;
  }

  if (def.action === 'issue') {
    // Issuing a pending policy sets the in-force dates to the issue moment.
    if (existing.issueDate !== statusDate) {
      changes.push({ field: 'issueDate', oldValue: existing.issueDate, newValue: statusDate });
      next.issueDate = statusDate;
    }
    if (!existing.effectiveDate || existing.effectiveDate < statusDate) {
      changes.push({ field: 'effectiveDate', oldValue: existing.effectiveDate, newValue: statusDate });
      next.effectiveDate = statusDate;
    }
  }

  if (def.action === 'premium') {
    const oldMonths = existing.paymentMonths ?? 0;
    changes.push({ field: 'paymentMonths', oldValue: oldMonths, newValue: oldMonths + 1 });
    next.paymentMonths = oldMonths + 1;
  }

  if (existing.statusDate !== statusDate) {
    changes.push({ field: 'statusDate', oldValue: existing.statusDate ?? null, newValue: statusDate });
    next.statusDate = statusDate;
  }

  const noteParts: string[] = [];
  if (def.action === 'free-look') noteParts.push('Free-look cancellation');
  if (request.note) noteParts.push(request.note);
  if (def.action === 'free-look') {
    const stamped = `[${statusDate}] ${noteParts.join(' — ')}`;
    const combined = existing.notes ? `${existing.notes}\n${stamped}` : stamped;
    changes.push({ field: 'notes', oldValue: existing.notes ?? null, newValue: combined });
    next.notes = combined;
  }

  const amount = request.amount ?? (def.action === 'premium' ? existing.premiumAmount : undefined);

  const auditNote =
    `${def.label} (${def.eventType}) recorded for ${statusDate}` +
    (amount !== undefined ? ` — amount $${amount.toFixed(2)}` : '') +
    (request.note ? ` — ${request.note}` : '');

  const policy = appendPolicyAudit(next, changes, auditNote);

  const event = await emitPolicyEvent(policy, def.eventType, occurredAt, {
    amount,
    note: noteParts.length ? noteParts.join(' — ') : undefined
  });

  return { policy, event };
};
