import {
  Policy,
  PolicyStatus,
  PolicyType,
  PolicyEventType,
  PolicyLifecycleAction
} from '@/lib/types';

// Pure transition rules for policy lifecycle actions. Shared by the
// /api/policies/[id]/lifecycle route (validation) and the policy detail UI
// (which buttons to show). No data access here — see lifecycleService.ts.

export interface LifecycleActionDefinition {
  action: PolicyLifecycleAction;
  label: string;
  eventType: PolicyEventType;
  /** Statuses the action may be applied from. */
  fromStatuses: PolicyStatus[];
  /** Resulting status (undefined = unchanged). */
  toStatus?: PolicyStatus;
  /** Restrict to a policy type (e.g. trust refund is Preneed-only). */
  onlyPolicyTypes?: PolicyType[];
  /** Whether the UI should ask for an amount. */
  takesAmount?: boolean;
  /** Whether the action is destructive (styled red, extra confirm). */
  destructive?: boolean;
  description: string;
}

export const LIFECYCLE_ACTIONS: LifecycleActionDefinition[] = [
  {
    action: 'issue',
    label: 'Issue policy',
    eventType: 'POLICY_ISSUED',
    fromStatuses: ['Pending'],
    toStatus: 'Active',
    description: 'Issue the pending policy and place it in force.'
  },
  {
    action: 'premium',
    label: 'Record premium',
    eventType: 'PREMIUM_COLLECTED',
    fromStatuses: ['Active'],
    takesAmount: true,
    description: 'Record a collected modal premium; increments payments made.'
  },
  {
    action: 'lapse',
    label: 'Lapse',
    eventType: 'POLICY_LAPSED',
    fromStatuses: ['Active'],
    toStatus: 'Lapsed',
    destructive: true,
    description: 'Policy lapsed for non-payment.'
  },
  {
    action: 'nsf',
    label: 'NSF return',
    eventType: 'NSF_RETURNED',
    fromStatuses: ['Active'],
    toStatus: 'NSF',
    destructive: true,
    description: 'Premium payment returned for insufficient funds.'
  },
  {
    action: 'surrender',
    label: 'Surrender',
    eventType: 'POLICY_SURRENDERED',
    fromStatuses: ['Active', 'Paid Up'],
    toStatus: 'Surrendered',
    takesAmount: true,
    destructive: true,
    description: 'Policy fully surrendered for its cash value.'
  },
  {
    action: 'reinstate',
    label: 'Reinstate',
    eventType: 'POLICY_REINSTATED',
    fromStatuses: ['Lapsed', 'NSF'],
    toStatus: 'Active',
    description: 'Return a lapsed / NSF policy to active status.'
  },
  {
    action: 'cancel',
    label: 'Cancel',
    eventType: 'POLICY_CANCELLED',
    fromStatuses: ['Active', 'Pending', 'Lapsed', 'NSF', 'Free Look'],
    toStatus: 'Cancelled',
    destructive: true,
    description: 'Cancel the policy.'
  },
  {
    action: 'free-look',
    label: 'Free look',
    eventType: 'FREE_LOOK_CANCELLED',
    fromStatuses: ['Active', 'Free Look'],
    toStatus: 'Cancelled',
    destructive: true,
    description: 'Cancelled by the owner within the free-look period; premium refunded in full.'
  },
  {
    action: 'trust-refund',
    label: 'Trust refund',
    eventType: 'TRUST_REFUND',
    fromStatuses: ['Active', 'Lapsed', 'NSF', 'Cancelled'],
    toStatus: 'Trust Refund',
    onlyPolicyTypes: ['Preneed'],
    takesAmount: true,
    destructive: true,
    description: 'Pre-need trust funds refunded to the purchaser.'
  },
  {
    action: 'annuitize',
    label: 'Annuitize',
    eventType: 'ANNUITIZATION_RECORDED',
    fromStatuses: ['Active'],
    toStatus: 'Annuitized',
    onlyPolicyTypes: ['Annuity'],
    description: 'Contract converted to an income stream.'
  }
];

export const getLifecycleAction = (action: string): LifecycleActionDefinition | undefined =>
  LIFECYCLE_ACTIONS.find(a => a.action === action);

export const isLifecycleActionAllowed = (
  def: LifecycleActionDefinition,
  policy: Pick<Policy, 'status' | 'policyType'>
): boolean =>
  def.fromStatuses.includes(policy.status) &&
  (!def.onlyPolicyTypes || def.onlyPolicyTypes.includes(policy.policyType));

/** Actions valid for the policy's current status and type (UI buttons). */
export const getAvailableLifecycleActions = (
  policy: Pick<Policy, 'status' | 'policyType'>
): LifecycleActionDefinition[] => LIFECYCLE_ACTIONS.filter(def => isLifecycleActionAllowed(def, policy));

/** Human-readable reason a transition is rejected, or null when allowed. */
export const explainLifecycleRejection = (
  def: LifecycleActionDefinition,
  policy: Pick<Policy, 'status' | 'policyType'>
): string | null => {
  if (def.onlyPolicyTypes && !def.onlyPolicyTypes.includes(policy.policyType)) {
    return `'${def.action}' only applies to ${def.onlyPolicyTypes.join(' / ')} policies (this policy is ${policy.policyType})`;
  }
  if (!def.fromStatuses.includes(policy.status)) {
    return `'${def.action}' is not allowed from status '${policy.status}' (allowed from: ${def.fromStatuses.join(', ')})`;
  }
  return null;
};
