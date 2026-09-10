'use client';

import { useState } from 'react';
import { Policy, PolicyLifecycleResult } from '@/lib/types';
import { applyPolicyLifecycleAction } from '@/lib/services/apiClient';
import { getAvailableLifecycleActions, LifecycleActionDefinition } from '@/lib/services/policyLifecycle';

interface PolicyLifecyclePanelProps {
  policy: Policy;
  /** Called with the updated policy + event after a successful action. */
  onApplied: (result: PolicyLifecycleResult) => void;
}

const TERMINAL_STATUSES: Policy['status'][] = ['Cancelled', 'Expired', 'Surrendered', 'Trust Refund', 'Annuitized'];

export default function PolicyLifecyclePanel({ policy, onApplied }: PolicyLifecyclePanelProps) {
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<string | null>(null);

  const actions = getAvailableLifecycleActions(policy);

  const handleAction = async (def: LifecycleActionDefinition) => {
    const summary =
      `${def.label} policy ${policy.policyNumber} as of ${occurredAt}?` +
      (def.toStatus ? `\n\nStatus: ${policy.status} → ${def.toStatus}` : '') +
      `\nEvent: ${def.eventType}` +
      (def.destructive ? '\n\nThis cannot be undone from the UI.' : '');
    if (!confirm(summary)) return;

    setBusy(def.action);
    setError(null);
    setLastMessage(null);
    try {
      const parsedAmount = amount.trim() === '' ? undefined : Number(amount);
      if (parsedAmount !== undefined && Number.isNaN(parsedAmount)) {
        throw new Error('Amount must be a number');
      }
      const result = await applyPolicyLifecycleAction(policy.id, {
        action: def.action,
        occurredAt,
        note: note.trim() || undefined,
        amount: def.takesAmount ? parsedAmount : undefined,
      });
      setLastMessage(`${def.eventType} recorded — delivery ${result.event.deliveryStatus}`);
      setNote('');
      setAmount('');
      onApplied(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lifecycle action failed');
    } finally {
      setBusy(null);
    }
  };

  const anyTakesAmount = actions.some(a => a.takesAmount);

  return (
    <div id="lifecycle" className="mt-6 bg-white shadow overflow-hidden sm:rounded-lg">
      <div className="px-4 py-5 sm:px-6">
        <h3 className="text-lg leading-6 font-medium text-gray-900">Lifecycle</h3>
        <p className="mt-1 max-w-2xl text-sm text-gray-700">
          Record policy servicing events. Each action updates the policy status and emits an event to the compensation webhook.
        </p>
      </div>
      <div className="border-t border-gray-200 px-4 py-5 sm:px-6">
        {actions.length === 0 ? (
          <p className="text-sm text-gray-700">
            No lifecycle actions available while the policy is <span className="font-medium">{policy.status}</span>
            {TERMINAL_STATUSES.includes(policy.status) ? ' (terminal status).' : '.'}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label htmlFor="lifecycle-occurredAt" className="block text-sm font-medium text-gray-700 mb-1">
                  Effective date
                </label>
                <input
                  type="date"
                  id="lifecycle-occurredAt"
                  value={occurredAt}
                  onChange={e => setOccurredAt(e.target.value)}
                  className="w-full p-2 border-2 border-retro-dark rounded focus:ring-retro-primary focus:border-retro-primary"
                />
              </div>
              {anyTakesAmount && (
                <div>
                  <label htmlFor="lifecycle-amount" className="block text-sm font-medium text-gray-700 mb-1">
                    Amount <span className="text-gray-500">(premium / surrender / refund; blank = modal premium)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    id="lifecycle-amount"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder={policy.premiumAmount.toString()}
                    className="w-full p-2 border-2 border-retro-dark rounded focus:ring-retro-primary focus:border-retro-primary"
                  />
                </div>
              )}
              <div className={anyTakesAmount ? '' : 'md:col-span-2'}>
                <label htmlFor="lifecycle-note" className="block text-sm font-medium text-gray-700 mb-1">
                  Note
                </label>
                <input
                  type="text"
                  id="lifecycle-note"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Optional reason / reference"
                  className="w-full p-2 border-2 border-retro-dark rounded focus:ring-retro-primary focus:border-retro-primary"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {actions.map(def => (
                <button
                  key={def.action}
                  type="button"
                  title={def.description}
                  disabled={busy !== null}
                  onClick={() => handleAction(def)}
                  className={`inline-flex items-center px-3 py-1.5 border rounded-md shadow-sm text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 ${
                    def.destructive
                      ? 'border-red-300 text-red-700 bg-white hover:bg-red-50 focus:ring-red-500'
                      : def.action === 'issue'
                        ? 'border-transparent text-white bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'
                        : 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50 focus:ring-indigo-500'
                  }`}
                >
                  {busy === def.action ? 'Working…' : def.label}
                </button>
              ))}
            </div>
          </>
        )}

        {error && (
          <div className="mt-4 p-2 border-2 border-red-500 bg-red-50 text-red-700 text-sm rounded">{error}</div>
        )}
        {lastMessage && !error && (
          <div className="mt-4 p-2 border-2 border-green-500 bg-green-50 text-green-800 text-sm rounded">{lastMessage}</div>
        )}
      </div>
    </div>
  );
}
