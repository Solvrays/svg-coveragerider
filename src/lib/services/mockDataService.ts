import { v4 as uuidv4 } from 'uuid';
import { 
  Policy, 
  PolicyHolder, 
  Beneficiary, 
  Benefit,
  AuditEntry, 
  FieldChange,
  CashValueDetails,
  SurrenderRequest,
  SurrenderType,
  SurrenderRequestStatus,
  PaymentMethod,
  PolicyLoan,
  PolicyEvent,
  PolicyEventDeliveryStatus
} from '@/lib/types';
import { 
  policies as initialPolicies, 
  policyHolders as initialPolicyHolders, 
  beneficiariesData as initialBeneficiaries,
  benefits as initialBenefits,
  auditEntries as initialAuditEntries,
  policyLoans as initialPolicyLoans,
  carrierProfile,
  signatory as signatoryProfile
} from '@/lib/data/mock-data';

// In-memory storage for mock data
let policies = [...initialPolicies];
let policyHolders = [...initialPolicyHolders];
let beneficiaries = [...initialBeneficiaries];
let benefits = [...initialBenefits];
let auditEntries = [...(initialAuditEntries || [])];
let policyLoans = [...(initialPolicyLoans || [])];
// Lifecycle events have no seed data — they only exist once recorded.
let policyEvents: PolicyEvent[] = [];
let dataInitialized = false;

// Function to reload data from persistence (called from server-side API routes)
export const reloadFromPersistence = () => {
  dataInitialized = false;
  ensureDataLoaded();
};

// Initialize data from persistence on first server-side access
const ensureDataLoaded = () => {
  if (typeof window === 'undefined' && !dataInitialized) {
    // Synchronous initialization for server-side
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('fs');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const path = require('path');
      const DATA_DIR = path.join(process.cwd(), 'data');
      
      const loadFromFile = <T extends { id: string }>(filename: string, fallback: T[]): T[] => {
        const filePath = path.join(DATA_DIR, filename);
        if (fs.existsSync(filePath)) {
          const store = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          if (store.records && Object.keys(store.records).length > 0) {
            return Object.values(store.records).map((r: { current: T }) => r.current);
          }
        }
        return fallback;
      };
      
      policies = loadFromFile<Policy>('policies.json', initialPolicies);
      policyHolders = loadFromFile<PolicyHolder>('policyHolders.json', initialPolicyHolders);
      beneficiaries = loadFromFile<Beneficiary>('beneficiaries.json', initialBeneficiaries);
      benefits = loadFromFile<Benefit>('benefits.json', initialBenefits);
      auditEntries = loadFromFile<AuditEntry>('auditEntries.json', initialAuditEntries || []);
      policyLoans = loadFromFile<PolicyLoan>('policyLoans.json', initialPolicyLoans || []);
      policyEvents = loadFromFile<PolicyEvent>('policyEvents.json', []);
      dataInitialized = true;
    } catch {
      // Ignore errors - use initial data
    }
  }
};

// Write the in-memory event list to data/policyEvents.json using the same
// { records: { [id]: { current } } } shape the loader above and the
// PersistenceService read, so export/import/reset/clear all see it.
const persistPolicyEvents = () => {
  if (typeof window !== 'undefined') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path');
    const DATA_DIR = path.join(process.cwd(), 'data');
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const now = new Date().toISOString();
    const records: Record<string, unknown> = {};
    for (const event of policyEvents) {
      records[event.id] = {
        id: event.id,
        original: event,
        current: event,
        lastModified: now,
        modificationHistory: []
      };
    }
    fs.writeFileSync(
      path.join(DATA_DIR, 'policyEvents.json'),
      JSON.stringify({ records, lastUpdated: now }, null, 2),
      'utf-8'
    );
  } catch {
    // Ignore write errors — in-memory copy is still authoritative for this process
  }
};

// Get current user (in a real app, this would come from authentication)
const getCurrentUser = () => {
  return {
    id: 'user-001',
    name: 'Admin User'
  };
};

// Generate a unique ID
const generateId = (prefix: string) => {
  return `${prefix}-${uuidv4()}`;
};

// Create audit entry
const createAuditEntry = (
  action: 'create' | 'update' | 'delete',
  entityType: 'policy' | 'policyholder' | 'beneficiary' | 'benefit' | 'policyLoan',
  entityId: string,
  changes?: FieldChange[],
  notes?: string
): AuditEntry => {
  const currentUser = getCurrentUser();
  
  return {
    id: generateId('audit'),
    timestamp: new Date().toISOString(),
    userId: currentUser.id,
    userName: currentUser.name,
    action,
    entityType,
    entityId,
    changes,
    notes
  };
};

// Policy methods
export const getPolicies = () => {
  ensureDataLoaded();
  return [...policies];
};

export const getPolicy = (id: string) => {
  ensureDataLoaded();
  return policies.find(p => p.id === id || p.policyNumber === id);
};

export const updatePolicy = (updatedPolicy: Policy, changes: FieldChange[]) => {
  // Create audit entry
  const auditEntry = createAuditEntry(
    'update',
    'policy',
    updatedPolicy.id,
    changes,
    `Policy updated on ${new Date().toLocaleString()}`
  );
  
  // Update policy with audit trail
  const policyWithAudit = {
    ...updatedPolicy,
    auditTrail: [
      ...(updatedPolicy.auditTrail || []),
      auditEntry
    ]
  };
  
  // Update policies array
  policies = policies.map(p => 
    p.id === policyWithAudit.id ? policyWithAudit : p
  );
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return policyWithAudit;
};

export const createPolicy = (newPolicy: Omit<Policy, 'id'>) => {
  const policy = {
    ...newPolicy,
    id: generateId('policy')
  } as Policy;
  
  // Create audit entry
  const auditEntry = createAuditEntry(
    'create',
    'policy',
    policy.id,
    undefined,
    `Policy created on ${new Date().toLocaleString()}`
  );
  
  // Add audit trail to policy
  policy.auditTrail = [auditEntry];
  
  // Add to policies array
  policies.push(policy);
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return policy;
};

// Policyholder methods
export const getPolicyHolders = () => {
  ensureDataLoaded();
  return [...policyHolders];
};

export const getPolicyHolder = (id: string) => {
  ensureDataLoaded();
  return policyHolders.find(ph => ph.id === id);
};

export const updatePolicyHolder = (updatedPolicyHolder: PolicyHolder, changes: FieldChange[]) => {
  // Create audit entry
  const auditEntry = createAuditEntry(
    'update',
    'policyholder',
    updatedPolicyHolder.id,
    changes,
    `Policyholder updated on ${new Date().toLocaleString()}`
  );
  
  // Update policyholder with audit trail
  const policyHolderWithAudit = {
    ...updatedPolicyHolder,
    auditTrail: [
      ...(updatedPolicyHolder.auditTrail || []),
      auditEntry
    ]
  };
  
  // Update policyHolders array
  policyHolders = policyHolders.map(ph => 
    ph.id === policyHolderWithAudit.id ? policyHolderWithAudit : ph
  );
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return policyHolderWithAudit;
};

export const createPolicyHolder = (newPolicyHolder: Omit<PolicyHolder, 'id'>) => {
  const policyHolder = {
    ...newPolicyHolder,
    id: generateId('ph')
  } as PolicyHolder;
  
  // Create audit entry
  const auditEntry = createAuditEntry(
    'create',
    'policyholder',
    policyHolder.id,
    undefined,
    `Policyholder created on ${new Date().toLocaleString()}`
  );
  
  // Add audit trail to policyholder
  policyHolder.auditTrail = [auditEntry];
  
  // Add to policyHolders array
  policyHolders.push(policyHolder);
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return policyHolder;
};

// Beneficiary methods
export const getBeneficiaries = () => {
  ensureDataLoaded();
  return [...beneficiaries];
};

export const getBeneficiary = (id: string) => {
  ensureDataLoaded();
  return beneficiaries.find(b => b.id === id);
};

export const getBeneficiariesByPolicyId = (policyId: string) => {
  ensureDataLoaded();
  return beneficiaries.filter(b => b.policyId === policyId);
};

export const updateBeneficiary = (updatedBeneficiary: Beneficiary, changes: FieldChange[]) => {
  // Create audit entry
  const auditEntry = createAuditEntry(
    'update',
    'beneficiary',
    updatedBeneficiary.id,
    changes,
    `Beneficiary updated on ${new Date().toLocaleString()}`
  );
  
  // Update beneficiary with audit trail
  const beneficiaryWithAudit = {
    ...updatedBeneficiary,
    auditTrail: [
      ...(updatedBeneficiary.auditTrail || []),
      auditEntry
    ]
  };
  
  // Update beneficiaries array
  beneficiaries = beneficiaries.map(b => 
    b.id === beneficiaryWithAudit.id ? beneficiaryWithAudit : b
  );
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return beneficiaryWithAudit;
};

export const createBeneficiary = (newBeneficiary: Omit<Beneficiary, 'id'>) => {
  const beneficiary = {
    ...newBeneficiary,
    id: generateId('ben')
  } as Beneficiary;
  
  // Create audit entry
  const auditEntry = createAuditEntry(
    'create',
    'beneficiary',
    beneficiary.id,
    undefined,
    `Beneficiary created on ${new Date().toLocaleString()}`
  );
  
  // Add audit trail to beneficiary
  beneficiary.auditTrail = [auditEntry];
  
  // Add to beneficiaries array
  beneficiaries.push(beneficiary);
  
  // Add to global audit entries
  auditEntries.push(auditEntry);
  
  return beneficiary;
};

export const deleteBeneficiary = (id: string): boolean => {
  const index = beneficiaries.findIndex(b => b.id === id);
  if (index === -1) return false;

  const [removed] = beneficiaries.splice(index, 1);

  // Keep the owning policy's beneficiaryIds list in sync
  policies = policies.map(p =>
    p.id === removed.policyId
      ? { ...p, beneficiaryIds: (p.beneficiaryIds || []).filter(bId => bId !== id) }
      : p
  );

  const auditEntry = createAuditEntry(
    'delete',
    'beneficiary',
    id,
    undefined,
    `Beneficiary deleted on ${new Date().toLocaleString()}`
  );
  auditEntries.push(auditEntry);

  return true;
};

// Audit trail methods
export const getAuditEntries = () => {
  return [...auditEntries];
};

export const getAuditEntriesByEntityId = (entityId: string) => {
  return auditEntries.filter(ae => ae.entityId === entityId);
};

export const getAuditEntriesByEntityType = (entityType: 'policy' | 'policyholder' | 'beneficiary' | 'benefit' | 'policyLoan') => {
  return auditEntries.filter(ae => ae.entityType === entityType);
};

// Reset mock data (for testing)
export const resetMockData = () => {
  policies = [...initialPolicies];
  policyHolders = [...initialPolicyHolders];
  beneficiaries = [...initialBeneficiaries];
  benefits = [...initialBenefits];
  policyLoans = [...(initialPolicyLoans || [])];
  auditEntries = [...initialAuditEntries || []];
  policyEvents = [];
};

// Policy lifecycle event methods
export const getPolicyEvents = () => {
  ensureDataLoaded();
  return [...policyEvents].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );
};

export const getPolicyEvent = (id: string) => {
  ensureDataLoaded();
  return policyEvents.find(e => e.id === id);
};

export const getPolicyEventsByPolicyId = (policyId: string) => {
  return getPolicyEvents().filter(e => e.policyId === policyId);
};

export const createPolicyEvent = (newEvent: Omit<PolicyEvent, 'id'>) => {
  ensureDataLoaded();
  const event: PolicyEvent = {
    ...newEvent,
    id: generateId('evt')
  };
  policyEvents.push(event);
  persistPolicyEvents();
  return event;
};

export const updatePolicyEventDelivery = (
  id: string,
  deliveryStatus: PolicyEventDeliveryStatus,
  deliveredAt: string | null,
  deliveryError?: string
) => {
  ensureDataLoaded();
  const index = policyEvents.findIndex(e => e.id === id);
  if (index === -1) return undefined;
  const updated: PolicyEvent = {
    ...policyEvents[index],
    deliveryStatus,
    deliveredAt,
    deliveryError
  };
  policyEvents[index] = updated;
  persistPolicyEvents();
  return updated;
};

// Add an audit entry to a policy without treating it as a generic field update
// (used by lifecycle actions so the note can describe the business event).
export const appendPolicyAudit = (
  policy: Policy,
  changes: FieldChange[],
  notes: string
) => {
  const auditEntry = createAuditEntry('update', 'policy', policy.id, changes, notes);
  const policyWithAudit: Policy = {
    ...policy,
    auditTrail: [...(policy.auditTrail || []), auditEntry]
  };
  policies = policies.map(p => (p.id === policyWithAudit.id ? policyWithAudit : p));
  auditEntries.push(auditEntry);
  return policyWithAudit;
};

/**
 * Next unused policy number for a product line: prefix (LFP-/PNP-/ANT-) plus
 * 8 digits starting at 10001101, always above any existing number with that
 * prefix so it never collides.
 */
export const generatePolicyNumber = (productLine: Policy['productLine'] | undefined, policyType: Policy['policyType']) => {
  ensureDataLoaded();
  const line = productLine ?? (policyType === 'Annuity' ? 'Annuity' : policyType === 'Preneed' ? 'Preneed' : 'Life');
  const prefix = line === 'Annuity' ? 'ANT-' : line === 'Preneed' ? 'PNP-' : 'LFP-';
  const existing = new Set(policies.map(p => p.policyNumber));
  let n = 10001101;
  while (existing.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
};

// Benefit methods
export const getBenefits = () => {
  ensureDataLoaded();
  return [...benefits];
};

export const getBenefit = (id: string) => {
  ensureDataLoaded();
  return benefits.find(b => b.id === id);
};

export const getBenefitsByPolicyId = (policyId: string) => {
  ensureDataLoaded();
  return benefits.filter(b => b.policyId === policyId);
};

export const updateBenefit = (updatedBenefit: Benefit, changes: FieldChange[]) => {
  const auditEntry = createAuditEntry(
    'update',
    'benefit',
    updatedBenefit.id,
    changes,
    `Benefit updated on ${new Date().toLocaleString()}`
  );

  const benefitWithAudit = {
    ...updatedBenefit,
    auditTrail: [
      ...(updatedBenefit.auditTrail || []),
      auditEntry
    ]
  };

  benefits = benefits.map(b =>
    b.id === benefitWithAudit.id ? benefitWithAudit : b
  );

  auditEntries.push(auditEntry);
  return benefitWithAudit;
};

export const createBenefit = (newBenefit: Omit<Benefit, 'id'>) => {
  const benefit = {
    ...newBenefit,
    id: generateId('bnf')
  } as Benefit;

  const auditEntry = createAuditEntry(
    'create',
    'benefit',
    benefit.id,
    undefined,
    `Benefit created on ${new Date().toLocaleString()}`
  );

  benefit.auditTrail = [auditEntry];
  benefits.push(benefit);
  auditEntries.push(auditEntry);
  return benefit;
};

export const deleteBenefit = (id: string): boolean => {
  const index = benefits.findIndex(b => b.id === id);
  if (index === -1) return false;
  benefits.splice(index, 1);
  return true;
};

// Policy Loan methods
export const getPolicyLoans = () => {
  ensureDataLoaded();
  return [...policyLoans];
};

export const getPolicyLoan = (id: string) => {
  ensureDataLoaded();
  return policyLoans.find(l => l.id === id);
};

export const getPolicyLoansByPolicyId = (policyId: string) => {
  ensureDataLoaded();
  return policyLoans.filter(l => l.policyId === policyId);
};

export const createPolicyLoan = (newLoan: Omit<PolicyLoan, 'id'>) => {
  const loan = {
    ...newLoan,
    id: generateId('loan')
  } as PolicyLoan;

  const auditEntry = createAuditEntry(
    'create',
    'policyLoan',
    loan.id,
    undefined,
    `Policy loan created on ${new Date().toLocaleString()}`
  );

  loan.auditTrail = [auditEntry];
  policyLoans.push(loan);
  auditEntries.push(auditEntry);
  return loan;
};

export const updatePolicyLoan = (updatedLoan: PolicyLoan, changes: FieldChange[]) => {
  const auditEntry = createAuditEntry(
    'update',
    'policyLoan',
    updatedLoan.id,
    changes,
    `Policy loan updated on ${new Date().toLocaleString()}`
  );

  const loanWithAudit = {
    ...updatedLoan,
    auditTrail: [
      ...(updatedLoan.auditTrail || []),
      auditEntry
    ]
  };

  policyLoans = policyLoans.map(l =>
    l.id === loanWithAudit.id ? loanWithAudit : l
  );

  auditEntries.push(auditEntry);
  return loanWithAudit;
};

// Combined package for letter-generation orchestration (e.g. PulseGene).
// Returns the policy (with policyholders expanded), carrier profile,
// signatory, and the most recent loan record's approval facts — everything
// the "Policy Loan Approval" DocuGene template needs except the
// `loanCalculation` namespace, which is computed by the external CalcGene
// Excel engine.
export const getPolicyLoanLetterData = (policyId: string) => {
  ensureDataLoaded();

  const policy = policies.find(p => p.id === policyId);
  if (!policy) return null;

  const expandedPolicyholders = (policy.policyholderIds || [])
    .map(id => policyHolders.find(ph => ph.id === id))
    .filter((ph): ph is PolicyHolder => Boolean(ph));

  const loansForPolicy = policyLoans
    .filter(l => l.policyId === policyId)
    .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime());
  const latestLoan = loansForPolicy[0];

  const formatCurrency = (amount: number) =>
    `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

  return {
    data: {
      id: policy.id,
      status: policy.status,
      cashValue: policy.cashValue,
      issueDate: policy.issueDate,
      faceAmount: policy.faceAmount,
      policyType: policy.policyType,
      policyNumber: policy.policyNumber,
      effectiveDate: policy.effectiveDate,
      policyholders: expandedPolicyholders.map(ph => ({
        id: ph.id,
        email: ph.email,
        phone: ph.phone,
        address: ph.address,
        lastName: ph.lastName,
        firstName: ph.firstName
      }))
    },
    carrier: carrierProfile,
    signatory: signatoryProfile,
    loanApproval: latestLoan ? {
      amount: formatCurrency(latestLoan.approvedAmount),
      cashValue: formatCurrency(latestLoan.cashValueReviewed),
      requestDate: formatDate(latestLoan.requestDate),
      interestRate: `${latestLoan.annualInterestRate.toFixed(2)}%`,
      effectiveDate: formatDate(latestLoan.effectiveDate),
      approvalNumber: latestLoan.approvalNumber,
      interestMethod: latestLoan.interestMethod,
      repaymentTerms: latestLoan.repaymentTerms,
      nextStepMessage: latestLoan.nextStepMessage,
      disbursementMethod: latestLoan.disbursementMethod,
      disbursementTiming: latestLoan.disbursementTiming
    } : null,
    correspondence: {
      // "Today" should reflect the server's local date, not a UTC-shifted one.
      letterDate: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    }
  };
};

// Mock cash value data for policies with cash value
const mockCashValues: Map<string, CashValueDetails> = new Map([
  ['pol-001', {
    policyId: 'pol-001',
    policyNumber: 'LFP-12345678',
    currentCashValue: 15000.00,
    surrenderValue: 14250.00,
    surrenderCharges: 750.00,
    loanBalance: 0,
    netSurrenderValue: 14250.00,
    accumulatedDividends: 1200.00,
    paidUpAdditions: 3500.00,
    guaranteedCashValue: 11250.00,
    nonGuaranteedCashValue: 3750.00,
    lastCalculatedDate: new Date().toISOString().split('T')[0]
  }],
  ['pol-003', {
    policyId: 'pol-003',
    policyNumber: 'LFP-34567890',
    currentCashValue: 25000.00,
    surrenderValue: 23750.00,
    surrenderCharges: 1250.00,
    loanBalance: 0,
    netSurrenderValue: 23750.00,
    accumulatedDividends: 2500.00,
    paidUpAdditions: 5000.00,
    guaranteedCashValue: 18750.00,
    nonGuaranteedCashValue: 6250.00,
    lastCalculatedDate: new Date().toISOString().split('T')[0]
  }],
  ['pol-004', {
    policyId: 'pol-004',
    policyNumber: 'ANT-45678901',
    currentCashValue: 102500.00,
    surrenderValue: 97375.00,
    surrenderCharges: 5125.00,
    loanBalance: 0,
    netSurrenderValue: 97375.00,
    accumulatedDividends: 2500.00,
    paidUpAdditions: 0,
    guaranteedCashValue: 100000.00,
    nonGuaranteedCashValue: 2500.00,
    lastCalculatedDate: new Date().toISOString().split('T')[0]
  }]
]);

// Mock surrender requests
const surrenderRequests: SurrenderRequest[] = [];

// Cash value functions
export const getCashValueDetails = (policyId: string): CashValueDetails | undefined => {
  const policy = getPolicy(policyId);
  
  if (!policy || policy.cashValue === undefined) {
    return undefined;
  }
  
  // Return existing cash value or generate mock data
  if (mockCashValues.has(policyId)) {
    return mockCashValues.get(policyId);
  }
  
  // Generate mock cash value for eligible policies
  const baseCashValue = policy.cashValue || 0;
  const surrenderCharges = baseCashValue * 0.05;
  
  const cashValue: CashValueDetails = {
    policyId,
    policyNumber: policy.policyNumber,
    currentCashValue: baseCashValue,
    surrenderValue: baseCashValue - surrenderCharges,
    surrenderCharges,
    loanBalance: 0,
    netSurrenderValue: baseCashValue - surrenderCharges,
    accumulatedDividends: baseCashValue * 0.08,
    paidUpAdditions: baseCashValue * 0.15,
    guaranteedCashValue: baseCashValue * 0.75,
    nonGuaranteedCashValue: baseCashValue * 0.25,
    lastCalculatedDate: new Date().toISOString().split('T')[0]
  };
  
  mockCashValues.set(policyId, cashValue);
  return cashValue;
};

export const calculateSurrenderValue = (
  policyId: string,
  surrenderType: SurrenderType,
  partialAmount?: number
): { grossAmount: number; surrenderCharges: number; taxWithholding: number; netAmount: number } | undefined => {
  const cashValue = getCashValueDetails(policyId);
  
  if (!cashValue) {
    return undefined;
  }
  
  let grossAmount: number;
  
  if (surrenderType === 'Full') {
    grossAmount = cashValue.currentCashValue;
  } else {
    // Partial surrender - use requested amount or 50% of cash value
    grossAmount = Math.min(partialAmount || cashValue.currentCashValue * 0.5, cashValue.currentCashValue * 0.9);
  }
  
  // Calculate charges (5% for full, 3% for partial)
  const chargeRate = surrenderType === 'Full' ? 0.05 : 0.03;
  const surrenderCharges = grossAmount * chargeRate;
  
  // Calculate tax withholding (10% federal)
  const taxWithholding = grossAmount * 0.10;
  
  const netAmount = grossAmount - surrenderCharges - taxWithholding;
  
  return {
    grossAmount: parseFloat(grossAmount.toFixed(2)),
    surrenderCharges: parseFloat(surrenderCharges.toFixed(2)),
    taxWithholding: parseFloat(taxWithholding.toFixed(2)),
    netAmount: parseFloat(netAmount.toFixed(2))
  };
};

export const createSurrenderRequest = (
  policyId: string,
  surrenderType: SurrenderType,
  requestedAmount: number,
  reason: string,
  paymentMethod: PaymentMethod,
  bankAccountLast4?: string
): SurrenderRequest | undefined => {
  const policy = getPolicy(policyId);
  if (!policy) return undefined;
  
  const calculation = calculateSurrenderValue(policyId, surrenderType, requestedAmount);
  
  if (!calculation) {
    return undefined;
  }
  
  const currentUser = getCurrentUser();
  
  const request: SurrenderRequest = {
    id: generateId('sr'),
    policyId,
    policyNumber: policy.policyNumber,
    requestDate: new Date().toISOString().split('T')[0],
    surrenderType,
    requestedAmount: calculation.grossAmount,
    netPayoutAmount: calculation.netAmount,
    surrenderCharges: calculation.surrenderCharges,
    taxWithholding: calculation.taxWithholding,
    status: 'Pending' as SurrenderRequestStatus,
    reason,
    paymentMethod,
    bankAccountLast4,
    auditTrail: [{
      id: generateId('audit'),
      timestamp: new Date().toISOString(),
      userId: currentUser.id,
      userName: currentUser.name,
      action: 'create',
      entityType: 'policy',
      entityId: policyId,
      notes: `Surrender request created: ${surrenderType} surrender for ${calculation.grossAmount}`
    }]
  };
  
  surrenderRequests.push(request);
  return request;
};

export const getSurrenderRequests = (policyId: string): SurrenderRequest[] => {
  return surrenderRequests.filter(req => req.policyId === policyId);
};

export const getSurrenderRequestById = (requestId: string): SurrenderRequest | undefined => {
  return surrenderRequests.find(req => req.id === requestId);
};

export const processSurrenderRequest = (
  requestId: string,
  approve: boolean
): SurrenderRequest | undefined => {
  const requestIndex = surrenderRequests.findIndex(req => req.id === requestId);
  
  if (requestIndex === -1) {
    return undefined;
  }
  
  const request = surrenderRequests[requestIndex];
  const currentUser = getCurrentUser();
  
  if (approve) {
    request.status = 'Approved' as SurrenderRequestStatus;
    request.processedDate = new Date().toISOString().split('T')[0];
    request.confirmationNumber = `CONF-${uuidv4().substring(0, 8).toUpperCase()}`;
    
    // If full surrender, update policy status
    if (request.surrenderType === 'Full') {
      const policy = getPolicy(request.policyId);
      if (policy) {
        const updatedPolicy = {
          ...policy,
          status: 'Cancelled' as const
        };
        updatePolicy(updatedPolicy, [{
          field: 'status',
          oldValue: policy.status,
          newValue: 'Cancelled'
        }]);
      }
    }
    
    // Add audit entry
    request.auditTrail = [
      ...(request.auditTrail || []),
      {
        id: generateId('audit'),
        timestamp: new Date().toISOString(),
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'update',
        entityType: 'policy',
        entityId: request.policyId,
        notes: `Surrender request approved. Confirmation: ${request.confirmationNumber}`
      }
    ];
  } else {
    request.status = 'Rejected' as SurrenderRequestStatus;
    request.processedDate = new Date().toISOString().split('T')[0];
    
    request.auditTrail = [
      ...(request.auditTrail || []),
      {
        id: generateId('audit'),
        timestamp: new Date().toISOString(),
        userId: currentUser.id,
        userName: currentUser.name,
        action: 'update',
        entityType: 'policy',
        entityId: request.policyId,
        notes: 'Surrender request rejected'
      }
    ];
  }
  
  surrenderRequests[requestIndex] = request;
  return request;
};

// Check if policy is eligible for surrender
export const isPolicyEligibleForSurrender = (policyId: string): { eligible: boolean; reason?: string } => {
  const policy = getPolicy(policyId);
  
  if (!policy) {
    return { eligible: false, reason: 'Policy not found' };
  }
  
  // Only certain policy types can be surrendered
  const surrenderableTypes = ['Whole Life', 'Universal Life', 'Variable Life', 'Annuity'];
  if (!surrenderableTypes.includes(policy.policyType)) {
    return { eligible: false, reason: 'This policy type cannot be surrendered' };
  }
  
  if (policy.status === 'Cancelled') {
    return { eligible: false, reason: 'Policy has already been cancelled' };
  }
  
  if (policy.status === 'Expired') {
    return { eligible: false, reason: 'Policy has expired' };
  }
  
  if (policy.status === 'Lapsed') {
    return { eligible: false, reason: 'Policy has lapsed' };
  }
  
  const cashValue = getCashValueDetails(policyId);
  if (!cashValue || cashValue.currentCashValue <= 0) {
    return { eligible: false, reason: 'Policy has no cash value' };
  }
  
  return { eligible: true };
};
