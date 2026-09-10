import {
  Policy,
  PolicyHolder,
  PolicyEvent,
  PolicyEventType,
  PolicyEventPolicySnapshot,
  PolicyEventWebhookBody,
  PaymentMode,
  PremiumFrequency
} from '@/lib/types';
import {
  getPolicyHolder,
  createPolicyEvent,
  updatePolicyEventDelivery
} from '@/lib/services/mockDataService';

// Outbound webhook for policy lifecycle events.
//
// The body shape (`PolicyEventWebhookBody`) is a contract with the downstream
// compensation system — field names must not change. Delivery is best-effort:
// failures are recorded on the event (deliveryStatus/deliveryError) so they
// can be redelivered from /events, and never propagate to the caller.

const WEBHOOK_TIMEOUT_MS = 10_000;
const SOURCE = 'coveragerider-pas' as const;

const PAYMENTS_PER_YEAR: Record<PremiumFrequency, number> = {
  Monthly: 12,
  Quarterly: 4,
  'Semi-Annual': 2,
  Annual: 1,
  Single: 1
};

export const toPaymentMode = (frequency: PremiumFrequency): PaymentMode => frequency;

/** Modal premium × payments per year; a single premium is counted once. */
export const annualizePremium = (policy: Policy): number => {
  if (policy.premiumFrequency === 'Single') {
    return policy.depositAmount ?? policy.premiumAmount;
  }
  return Math.round(policy.premiumAmount * PAYMENTS_PER_YEAR[policy.premiumFrequency] * 100) / 100;
};

const policyholderName = (policy: Policy): string | null => {
  const holder: PolicyHolder | undefined = policy.policyholderIds?.length
    ? getPolicyHolder(policy.policyholderIds[0])
    : undefined;
  return holder ? `${holder.firstName} ${holder.lastName}`.trim() : null;
};

export const buildPolicySnapshot = (policy: Policy): PolicyEventPolicySnapshot => ({
  policyNumber: policy.policyNumber,
  policyType: policy.policyType,
  status: policy.status,
  carrierLegalName: policy.carrier ?? null,
  productCode: policy.productCode ?? null,
  productLine: policy.productLine ?? null,
  writingAgentId: policy.writingAgentId ?? null,
  writingAgentName: policy.writingAgentName ?? null,
  agentSplit: policy.agentSplit ?? 1,
  state: policy.state ?? null,
  issueDate: policy.issueDate,
  effectiveDate: policy.effectiveDate,
  statusDate: policy.statusDate ?? policy.effectiveDate,
  modalPremium: policy.premiumAmount,
  annualizedPremium: annualizePremium(policy),
  premiumFrequency: policy.premiumFrequency,
  contractAmount: policy.contractAmount ?? null,
  depositAmount: policy.depositAmount ?? null,
  faceAmount: policy.faceAmount,
  paymentMode: toPaymentMode(policy.premiumFrequency),
  paymentMonths: policy.paymentMonths ?? 0,
  fundingSource: policy.fundingSource ?? null,
  isReplacement: policy.isReplacement ?? false,
  replacedPolicyNumber: policy.replacedPolicyNumber ?? null,
  funeralHomeName: policy.funeralHomeName ?? null,
  caseName: policy.caseName ?? null,
  policyholderName: policyholderName(policy)
});

export const buildWebhookBody = (event: PolicyEvent): PolicyEventWebhookBody => ({
  // Optional routing hint for orchestration receivers (PulseGene looks up the
  // workflow to run by this tag). Absent when not configured.
  ...(process.env.PAS_EVENT_WEBHOOK_TAG ? { tag: process.env.PAS_EVENT_WEBHOOK_TAG } : {}),
  eventId: event.id,
  eventType: event.eventType,
  occurredAt: event.occurredAt,
  source: SOURCE,
  policy: event.payload.policy
});

/** Record a new (pending) event for a policy. Does not publish. */
export const recordPolicyEvent = (
  policy: Policy,
  eventType: PolicyEventType,
  occurredAt: string,
  extras?: { amount?: number; note?: string }
): PolicyEvent =>
  createPolicyEvent({
    policyNumber: policy.policyNumber,
    policyId: policy.id,
    eventType,
    occurredAt,
    payload: {
      policy: buildPolicySnapshot(policy),
      ...(extras?.amount !== undefined ? { amount: extras.amount } : {}),
      ...(extras?.note ? { note: extras.note } : {})
    },
    deliveredAt: null,
    deliveryStatus: 'pending'
  });

/**
 * POST the event to PAS_EVENT_WEBHOOK_URL and record the outcome on the event.
 * Never throws. Self-signed TLS is only accepted when the environment already
 * sets NODE_TLS_REJECT_UNAUTHORIZED=0 — this module does not set it.
 */
export const publishPolicyEvent = async (event: PolicyEvent): Promise<PolicyEvent> => {
  const url = process.env.PAS_EVENT_WEBHOOK_URL;
  if (!url) {
    return (
      updatePolicyEventDelivery(event.id, 'pending', null, 'PAS_EVENT_WEBHOOK_URL not configured') ?? event
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-pas-webhook-secret': process.env.PAS_EVENT_WEBHOOK_SECRET ?? ''
      },
      body: JSON.stringify(buildWebhookBody(event)),
      signal: controller.signal
    });

    if (response.ok) {
      return updatePolicyEventDelivery(event.id, 'delivered', new Date().toISOString(), undefined) ?? event;
    }

    const text = await response.text().catch(() => '');
    const error = `HTTP ${response.status}${text ? `: ${text.slice(0, 500)}` : ''}`;
    return updatePolicyEventDelivery(event.id, 'failed', null, error) ?? event;
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `Timed out after ${WEBHOOK_TIMEOUT_MS / 1000}s`
        : err instanceof Error
          ? err.message
          : 'Unknown error';
    return updatePolicyEventDelivery(event.id, 'failed', null, message) ?? event;
  } finally {
    clearTimeout(timer);
  }
};

/** Convenience: record + publish in one step. */
export const emitPolicyEvent = async (
  policy: Policy,
  eventType: PolicyEventType,
  occurredAt: string,
  extras?: { amount?: number; note?: string }
): Promise<PolicyEvent> => {
  const event = recordPolicyEvent(policy, eventType, occurredAt, extras);
  return publishPolicyEvent(event);
};
