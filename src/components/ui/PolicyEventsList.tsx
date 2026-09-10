'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowPathIcon, ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline';
import { PolicyEvent, PolicyEventDeliveryStatus } from '@/lib/types';
import { redeliverEvent } from '@/lib/services/apiClient';

interface PolicyEventsListProps {
  events: PolicyEvent[];
  /** Show the policy number column / link (hidden on the policy detail page). */
  showPolicy?: boolean;
  /** Called with the updated event after a redeliver attempt. */
  onEventUpdated?: (event: PolicyEvent) => void;
  emptyMessage?: string;
}

const STATUS_CLASSES: Record<PolicyEventDeliveryStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  delivered: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
};

export function EventDeliveryBadge({ status }: { status: PolicyEventDeliveryStatus }) {
  return (
    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${STATUS_CLASSES[status]}`}>
      {status}
    </span>
  );
}

export default function PolicyEventsList({
  events,
  showPolicy = false,
  onEventUpdated,
  emptyMessage = 'No lifecycle events recorded.',
}: PolicyEventsListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRedeliver = async (event: PolicyEvent) => {
    setBusyId(event.id);
    setError(null);
    try {
      const updated = await redeliverEvent(event.id);
      onEventUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redeliver failed');
    } finally {
      setBusyId(null);
    }
  };

  if (events.length === 0) {
    return (
      <div className="px-4 py-5 sm:px-6">
        <p className="text-sm text-gray-700">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="mx-4 mt-3 p-2 border-2 border-red-500 bg-red-50 text-red-700 text-sm rounded">{error}</div>
      )}
      <ul className="divide-y divide-gray-200">
        {events.map((event) => {
          const expanded = expandedId === event.id;
          return (
            <li key={event.id} className="px-4 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-gray-900 font-mono">{event.eventType}</span>
                    <EventDeliveryBadge status={event.deliveryStatus} />
                    {showPolicy && (
                      <Link href={`/policies/${event.policyId}`} className="text-sm text-indigo-600 hover:text-indigo-900">
                        {event.policyNumber}
                      </Link>
                    )}
                  </div>
                  <div className="mt-1 text-sm text-gray-700">
                    Occurred {new Date(event.occurredAt).toLocaleString()}
                    {event.deliveredAt && <> • Delivered {new Date(event.deliveredAt).toLocaleString()}</>}
                    {event.payload.amount !== undefined && (
                      <> • Amount ${event.payload.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</>
                    )}
                  </div>
                  {event.payload.note && <div className="mt-1 text-sm text-gray-700 italic">{event.payload.note}</div>}
                  {event.deliveryError && (
                    <div className="mt-1 text-xs text-red-700 font-mono break-all">{event.deliveryError}</div>
                  )}
                  <div className="mt-1 text-xs text-gray-500 font-mono">{event.id}</div>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : event.id)}
                    className="inline-flex items-center px-2 py-1 border border-gray-300 rounded-md text-xs font-medium text-gray-700 bg-white hover:bg-gray-50"
                  >
                    {expanded ? <ChevronUpIcon className="h-4 w-4 mr-1" /> : <ChevronDownIcon className="h-4 w-4 mr-1" />}
                    Payload
                  </button>
                  <button
                    type="button"
                    disabled={busyId === event.id}
                    onClick={() => handleRedeliver(event)}
                    className="inline-flex items-center px-2 py-1 border border-gray-300 rounded-md text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
                  >
                    <ArrowPathIcon className={`h-4 w-4 mr-1 ${busyId === event.id ? 'animate-spin' : ''}`} />
                    Redeliver
                  </button>
                </div>
              </div>
              {expanded && (
                <pre className="mt-3 p-3 bg-gray-100 border-2 border-gray-300 rounded-md text-xs overflow-x-auto">
                  {JSON.stringify(
                    {
                      eventId: event.id,
                      eventType: event.eventType,
                      occurredAt: event.occurredAt,
                      source: 'coveragerider-pas',
                      policy: event.payload.policy,
                    },
                    null,
                    2
                  )}
                </pre>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
