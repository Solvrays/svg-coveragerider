'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {
  fetchWritingAgents,
  fetchPolicyHolders,
  fetchPolicies,
  createPolicy,
  createPolicyHolder,
  updatePolicyHolder,
} from '@/lib/services/apiClient';
import {
  Policy,
  PolicyHolder,
  PolicyType,
  PolicyStatus,
  PremiumFrequency,
  WritingAgent,
} from '@/lib/types';
import { formatWritingAgentLabel } from '@/lib/data/writing-agents';

interface NewPolicyFormData {
  writingAgentId: string;
  policyholderId: string;
  newPolicyholderName: string;
  policyType: PolicyType;
  productLine: 'Life' | 'Preneed' | 'Annuity';
  productCode: string;
  carrier: string;
  state: string;
  issueDate: string;
  premiumAmount: string;
  premiumFrequency: PremiumFrequency;
  faceAmount: string;
  agentSplit: string;
  caseName: string;
  funeralHomeName: string;
  status: Extract<PolicyStatus, 'Active' | 'Pending'>;
  notes: string;
}

const POLICY_TYPES: PolicyType[] = ['Term Life', 'Whole Life', 'Universal Life', 'Variable Life', 'Annuity', 'Group Life', 'Preneed'];
const PRODUCT_LINES: NewPolicyFormData['productLine'][] = ['Life', 'Preneed', 'Annuity'];
const PREMIUM_FREQUENCIES: PremiumFrequency[] = ['Monthly', 'Quarterly', 'Semi-Annual', 'Annual', 'Single'];
const PRODUCT_CODE_SUGGESTIONS = ['WL', 'TL10', 'TL20', 'TL30', 'IUL', 'GUL', 'VUL', 'FE-LVL', 'FE-GRD', 'PN-3', 'PN-5', 'PN-SP', 'PN-TRUST', 'FIA', 'MYGA', 'FA', 'VA', 'SPIA', 'DIA'];
// Carriers used by the compensation demo book; the picker also adds any carrier found on existing policies.
const DEFAULT_CARRIERS = ['Carrier Alpha', 'Carrier Beta', 'Carrier Gamma', 'Carrier Delta', 'Carrier Epsilon', 'Carrier Zeta', 'Carrier Eta', 'Carrier Theta', 'Preneed Mutual', 'Heritage Trust'];
const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];

const productLineForType = (type: PolicyType): NewPolicyFormData['productLine'] =>
  type === 'Annuity' ? 'Annuity' : type === 'Preneed' ? 'Preneed' : 'Life';

export default function NewPolicyPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<WritingAgent[]>([]);
  const [policyHolders, setPolicyHolders] = useState<PolicyHolder[]>([]);
  const [existingPolicies, setExistingPolicies] = useState<Policy[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState<NewPolicyFormData>({
    writingAgentId: '',
    policyholderId: '',
    newPolicyholderName: '',
    policyType: 'Term Life',
    productLine: 'Life',
    productCode: '',
    carrier: 'Carrier Alpha',
    state: '',
    issueDate: new Date().toISOString().slice(0, 10),
    premiumAmount: '',
    premiumFrequency: 'Monthly',
    faceAmount: '',
    agentSplit: '1',
    caseName: '',
    funeralHomeName: '',
    status: 'Active',
    notes: '',
  });

  useEffect(() => {
    Promise.all([fetchWritingAgents(), fetchPolicyHolders(), fetchPolicies()])
      .then(([agentsData, holdersData, policiesData]) => {
        setAgents(agentsData);
        setPolicyHolders(holdersData);
        setExistingPolicies(policiesData);
      })
      .catch(error => console.error('Error loading form data:', error));
  }, []);

  const carriers = useMemo(() => {
    const set = new Set<string>(DEFAULT_CARRIERS);
    existingPolicies.forEach(p => p.carrier && set.add(p.carrier));
    return Array.from(set).sort();
  }, [existingPolicies]);

  const selectedAgent = agents.find(a => a.agentId === formData.writingAgentId);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const next = { ...prev, [name]: value } as NewPolicyFormData;
      // Keep product line in step with the policy type unless the user overrides it.
      if (name === 'policyType') {
        next.productLine = productLineForType(value as PolicyType);
        if (value === 'Annuity' || value === 'Preneed') next.premiumFrequency = 'Single';
      }
      // Default issue state to the agent's resident state.
      if (name === 'writingAgentId' && !prev.state) {
        const agent = agents.find(a => a.agentId === value);
        if (agent) next.state = agent.state;
      }
      return next;
    });
    if (formErrors[name]) {
      setFormErrors({ ...formErrors, [name]: '' });
    }
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.writingAgentId) errors.writingAgentId = 'Writing agent is required';
    if (!formData.policyholderId && !formData.newPolicyholderName.trim()) {
      errors.policyholderId = 'Select a policyholder or enter a name to create one';
    }
    if (formData.newPolicyholderName.trim() && formData.newPolicyholderName.trim().split(/\s+/).length < 2) {
      errors.newPolicyholderName = 'Enter first and last name';
    }
    if (!formData.carrier) errors.carrier = 'Carrier is required';
    if (!formData.state) errors.state = 'Issue state is required';
    if (!formData.issueDate) errors.issueDate = 'Issue date is required';
    const premium = Number(formData.premiumAmount);
    if (formData.premiumAmount === '' || Number.isNaN(premium) || premium <= 0) errors.premiumAmount = 'Premium must be greater than 0';
    const face = Number(formData.faceAmount);
    if (formData.faceAmount === '' || Number.isNaN(face) || face < 0) errors.faceAmount = 'Face amount must be 0 or more';
    const split = Number(formData.agentSplit);
    if (Number.isNaN(split) || split <= 0 || split > 1) errors.agentSplit = 'Agent split must be between 0 and 1';
    if (formData.policyType === 'Preneed' && !formData.funeralHomeName.trim()) {
      errors.funeralHomeName = 'Funeral home is required for pre-need';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setIsSaving(true);
    try {
      let policyholderId = formData.policyholderId;
      let holder: PolicyHolder | undefined = policyHolders.find(ph => ph.id === policyholderId);

      if (!policyholderId) {
        const [firstName, ...rest] = formData.newPolicyholderName.trim().split(/\s+/);
        const lastName = rest.join(' ');
        holder = await createPolicyHolder({
          firstName,
          lastName,
          dateOfBirth: '',
          ssn: '',
          email: '',
          phone: '',
          address: { street: '', city: '', state: formData.state, zipCode: '', country: 'USA' },
          policies: [],
          notes: 'Quick-created from New Policy form',
        });
        policyholderId = holder.id;
      }

      const premiumAmount = Number(formData.premiumAmount);
      const isSingle = formData.premiumFrequency === 'Single';

      const created = await createPolicy({
        policyType: formData.policyType,
        status: formData.status,
        issueDate: formData.issueDate,
        effectiveDate: formData.issueDate,
        statusDate: formData.issueDate,
        premiumAmount,
        premiumFrequency: formData.premiumFrequency,
        faceAmount: Number(formData.faceAmount),
        policyholderIds: [policyholderId],
        beneficiaryIds: [],
        writingAgentId: formData.writingAgentId,
        writingAgentName: selectedAgent?.name,
        productLine: formData.productLine,
        productCode: formData.productCode.trim() || undefined,
        carrier: formData.carrier,
        agentSplit: Number(formData.agentSplit),
        state: formData.state,
        caseName: formData.caseName.trim() || (holder ? `${holder.lastName} Household` : undefined),
        funeralHomeName: formData.policyType === 'Preneed' ? formData.funeralHomeName.trim() : undefined,
        depositAmount: isSingle ? premiumAmount : undefined,
        paymentMonths: 0,
        isReplacement: false,
        notes: formData.notes.trim() || undefined,
      });

      // Best-effort: link the policy back to the policyholder record.
      if (holder) {
        try {
          await updatePolicyHolder(holder.id, { policies: [...(holder.policies || []), created.id] });
        } catch (linkError) {
          console.warn('Could not link policy to policyholder:', linkError);
        }
      }

      router.push(`/policies/${created.id}`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to create policy');
      setIsSaving(false);
    }
  };

  const inputClass = (field: string) =>
    `w-full p-2 border-2 ${formErrors[field] ? 'border-red-500' : 'border-retro-dark'} rounded focus:ring-retro-primary focus:border-retro-primary`;

  return (
    <DashboardLayout>
      <div className="py-4">
        <div className="flex items-center mb-6">
          <Link href="/policies" className="text-indigo-600 hover:text-indigo-900 flex items-center">
            <ArrowLeftIcon className="h-4 w-4 mr-1" />
            Back to Policies
          </Link>
        </div>

        <div className="bg-white shadow overflow-hidden sm:rounded-lg">
          <div className="px-4 py-5 sm:px-6">
            <h1 className="text-2xl font-semibold text-gray-900">New Policy</h1>
            <p className="mt-1 text-sm text-gray-700">
              Issue a policy for a writing agent. Creating it as <span className="font-medium">Active</span> emits a{' '}
              <span className="font-mono">POLICY_ISSUED</span> event immediately; <span className="font-medium">Pending</span> waits for the Issue action.
              The policy number is generated automatically.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="border-t border-gray-200 px-4 py-5 sm:px-6">
            {submitError && (
              <div className="mb-4 p-3 border-2 border-red-500 bg-red-50 text-red-700 text-sm rounded">{submitError}</div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
              {/* Producer */}
              <div className="md:col-span-2">
                <h2 className="text-lg font-semibold mb-4 border-b-2 border-retro-primary pb-2">Producer</h2>
              </div>

              <div className="mb-4 md:col-span-2">
                <label htmlFor="writingAgentId" className="block text-sm font-medium text-gray-700 mb-1">
                  Writing Agent <span className="text-red-500">*</span>
                </label>
                <select id="writingAgentId" name="writingAgentId" value={formData.writingAgentId} onChange={handleInputChange} className={inputClass('writingAgentId')}>
                  <option value="">Select Writing Agent</option>
                  {agents.map(agent => (
                    <option key={agent.agentId} value={agent.agentId} disabled={agent.status !== 'Active'}>
                      {formatWritingAgentLabel(agent)}{agent.status !== 'Active' ? ' (inactive)' : ''}
                    </option>
                  ))}
                </select>
                {formErrors.writingAgentId && <p className="mt-1 text-sm text-red-500">{formErrors.writingAgentId}</p>}
                {selectedAgent && (
                  <p className="mt-1 text-xs text-gray-500">
                    Upline: {selectedAgent.uplineAgentId ?? 'none'} · Resident state: {selectedAgent.state}
                  </p>
                )}
              </div>

              <div className="mb-4">
                <label htmlFor="agentSplit" className="block text-sm font-medium text-gray-700 mb-1">
                  Agent Split (0–1) <span className="text-red-500">*</span>
                </label>
                <input type="number" id="agentSplit" name="agentSplit" step="0.05" min="0.05" max="1" value={formData.agentSplit} onChange={handleInputChange} className={inputClass('agentSplit')} />
                {formErrors.agentSplit && <p className="mt-1 text-sm text-red-500">{formErrors.agentSplit}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="caseName" className="block text-sm font-medium text-gray-700 mb-1">Case Name</label>
                <input type="text" id="caseName" name="caseName" value={formData.caseName} onChange={handleInputChange} placeholder="e.g. Morgan Family" className={inputClass('caseName')} />
              </div>

              {/* Policyholder */}
              <div className="md:col-span-2">
                <h2 className="text-lg font-semibold mb-4 border-b-2 border-retro-primary pb-2 mt-4">Policyholder</h2>
              </div>

              <div className="mb-4">
                <label htmlFor="policyholderId" className="block text-sm font-medium text-gray-700 mb-1">Existing Policyholder</label>
                <select id="policyholderId" name="policyholderId" value={formData.policyholderId} onChange={handleInputChange} className={inputClass('policyholderId')} disabled={Boolean(formData.newPolicyholderName.trim())}>
                  <option value="">Select Policyholder</option>
                  {policyHolders.map(ph => (
                    <option key={ph.id} value={ph.id}>
                      {ph.lastName}, {ph.firstName}{ph.address?.state ? ` (${ph.address.state})` : ''}
                    </option>
                  ))}
                </select>
                {formErrors.policyholderId && <p className="mt-1 text-sm text-red-500">{formErrors.policyholderId}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="newPolicyholderName" className="block text-sm font-medium text-gray-700 mb-1">…or quick-create by name</label>
                <input type="text" id="newPolicyholderName" name="newPolicyholderName" value={formData.newPolicyholderName} onChange={handleInputChange} placeholder="First Last" className={inputClass('newPolicyholderName')} disabled={Boolean(formData.policyholderId)} />
                {formErrors.newPolicyholderName && <p className="mt-1 text-sm text-red-500">{formErrors.newPolicyholderName}</p>}
              </div>

              {/* Product */}
              <div className="md:col-span-2">
                <h2 className="text-lg font-semibold mb-4 border-b-2 border-retro-primary pb-2 mt-4">Product</h2>
              </div>

              <div className="mb-4">
                <label htmlFor="policyType" className="block text-sm font-medium text-gray-700 mb-1">
                  Policy Type <span className="text-red-500">*</span>
                </label>
                <select id="policyType" name="policyType" value={formData.policyType} onChange={handleInputChange} className={inputClass('policyType')}>
                  {POLICY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="mb-4">
                <label htmlFor="productLine" className="block text-sm font-medium text-gray-700 mb-1">
                  Product Line <span className="text-red-500">*</span>
                </label>
                <select id="productLine" name="productLine" value={formData.productLine} onChange={handleInputChange} className={inputClass('productLine')}>
                  {PRODUCT_LINES.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>

              <div className="mb-4">
                <label htmlFor="productCode" className="block text-sm font-medium text-gray-700 mb-1">Product Code</label>
                <input type="text" id="productCode" name="productCode" list="product-code-suggestions" value={formData.productCode} onChange={handleInputChange} placeholder="WL, TL20, IUL, PN-5, FIA…" className={inputClass('productCode')} />
                <datalist id="product-code-suggestions">
                  {PRODUCT_CODE_SUGGESTIONS.map(code => <option key={code} value={code} />)}
                </datalist>
              </div>

              <div className="mb-4">
                <label htmlFor="carrier" className="block text-sm font-medium text-gray-700 mb-1">
                  Carrier <span className="text-red-500">*</span>
                </label>
                <select id="carrier" name="carrier" value={formData.carrier} onChange={handleInputChange} className={inputClass('carrier')}>
                  <option value="">Select Carrier</option>
                  {carriers.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                {formErrors.carrier && <p className="mt-1 text-sm text-red-500">{formErrors.carrier}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="state" className="block text-sm font-medium text-gray-700 mb-1">
                  Issue State <span className="text-red-500">*</span>
                </label>
                <select id="state" name="state" value={formData.state} onChange={handleInputChange} className={inputClass('state')}>
                  <option value="">Select State</option>
                  {US_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                {formErrors.state && <p className="mt-1 text-sm text-red-500">{formErrors.state}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="issueDate" className="block text-sm font-medium text-gray-700 mb-1">
                  Issue Date <span className="text-red-500">*</span>
                </label>
                <input type="date" id="issueDate" name="issueDate" value={formData.issueDate} onChange={handleInputChange} className={inputClass('issueDate')} />
                {formErrors.issueDate && <p className="mt-1 text-sm text-red-500">{formErrors.issueDate}</p>}
              </div>

              {formData.policyType === 'Preneed' && (
                <div className="mb-4 md:col-span-2">
                  <label htmlFor="funeralHomeName" className="block text-sm font-medium text-gray-700 mb-1">
                    Funeral Home <span className="text-red-500">*</span>
                  </label>
                  <input type="text" id="funeralHomeName" name="funeralHomeName" value={formData.funeralHomeName} onChange={handleInputChange} placeholder="e.g. Evergreen Memorial" className={inputClass('funeralHomeName')} />
                  {formErrors.funeralHomeName && <p className="mt-1 text-sm text-red-500">{formErrors.funeralHomeName}</p>}
                </div>
              )}

              {/* Premium & coverage */}
              <div className="md:col-span-2">
                <h2 className="text-lg font-semibold mb-4 border-b-2 border-retro-primary pb-2 mt-4">Premium &amp; Coverage</h2>
              </div>

              <div className="mb-4">
                <label htmlFor="premiumAmount" className="block text-sm font-medium text-gray-700 mb-1">
                  {formData.premiumFrequency === 'Single' ? 'Single Premium / Deposit' : 'Modal Premium'} <span className="text-red-500">*</span>
                </label>
                <input type="number" id="premiumAmount" name="premiumAmount" step="0.01" min="0" value={formData.premiumAmount} onChange={handleInputChange} className={inputClass('premiumAmount')} />
                {formErrors.premiumAmount && <p className="mt-1 text-sm text-red-500">{formErrors.premiumAmount}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="premiumFrequency" className="block text-sm font-medium text-gray-700 mb-1">
                  Premium Frequency <span className="text-red-500">*</span>
                </label>
                <select id="premiumFrequency" name="premiumFrequency" value={formData.premiumFrequency} onChange={handleInputChange} className={inputClass('premiumFrequency')}>
                  {PREMIUM_FREQUENCIES.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>

              <div className="mb-4">
                <label htmlFor="faceAmount" className="block text-sm font-medium text-gray-700 mb-1">
                  Face Amount <span className="text-red-500">*</span>
                </label>
                <input type="number" id="faceAmount" name="faceAmount" step="1" min="0" value={formData.faceAmount} onChange={handleInputChange} className={inputClass('faceAmount')} />
                {formErrors.faceAmount && <p className="mt-1 text-sm text-red-500">{formErrors.faceAmount}</p>}
              </div>

              <div className="mb-4">
                <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                  Status <span className="text-red-500">*</span>
                </label>
                <select id="status" name="status" value={formData.status} onChange={handleInputChange} className={inputClass('status')}>
                  <option value="Active">Active (issue now — emits POLICY_ISSUED)</option>
                  <option value="Pending">Pending (issue later from the policy page)</option>
                </select>
              </div>

              <div className="mb-4 md:col-span-2">
                <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea id="notes" name="notes" rows={2} value={formData.notes} onChange={handleInputChange} className={inputClass('notes')} />
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-4 pt-4 border-t border-gray-200">
              <Link href="/policies" className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
              >
                {isSaving ? 'Creating…' : formData.status === 'Active' ? 'Issue Policy' : 'Create Pending Policy'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
