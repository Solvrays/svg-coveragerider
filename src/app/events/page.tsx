'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import DashboardLayout from '@/components/layout/DashboardLayout';
import PolicyEventsList from '@/components/ui/PolicyEventsList';
import { fetchEvents, redeliverEvent } from '@/lib/services/apiClient';
import { PolicyEvent, PolicyEventDeliveryStatus } from '@/lib/types';

type StatusFilter = PolicyEventDeliveryStatus | '';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed', label: 'Failed' },
];

export default function EventsPage() {
  const [events, setEvents] = useState<PolicyEvent[]>([]);
  const [status, setStatus] = useState<StatusFilter>('');
  const [loading, setLoading] = useState(true);
  const [redeliveringAll, setRedeliveringAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((filter: StatusFilter) => {
    fetchEvents(filter)
      .then(data => {
        setEvents(data);
        setError(null);
        setLoading(false);
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Failed to load events');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load(status);
  }, [load, status]);

  const handleRefresh = () => {
    setLoading(true);
    load(status);
  };

  const handleEventUpdated = (updated: PolicyEvent) => {
    setEvents(prev => prev.map(e => (e.id === updated.id ? updated : e)));
  };

  const undelivered = events.filter(e => e.deliveryStatus !== 'delivered');

  const handleRedeliverAll = async () => {
    if (undelivered.length === 0) return;
    if (!confirm(`Redeliver ${undelivered.length} undelivered event(s) to the webhook?`)) return;
    setRedeliveringAll(true);
    try {
      // Oldest first so the consumer sees them in order.
      for (const event of [...undelivered].reverse()) {
        const updated = await redeliverEvent(event.id);
        handleEventUpdated(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redeliver failed');
    } finally {
      setRedeliveringAll(false);
    }
  };

  const counts = events.reduce<Record<PolicyEventDeliveryStatus, number>>(
    (acc, e) => ({ ...acc, [e.deliveryStatus]: acc[e.deliveryStatus] + 1 }),
    { pending: 0, delivered: 0, failed: 0 }
  );

  return (
    <DashboardLayout>
      <div className="py-4">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Events</h1>
            <p className="mt-1 text-sm text-gray-700">
              Policy lifecycle events emitted to the compensation webhook (<span className="font-mono">PAS_EVENT_WEBHOOK_URL</span>).
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex items-center px-3 py-1.5 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              <ArrowPathIcon className={`h-4 w-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleRedeliverAll}
              disabled={redeliveringAll || undelivered.length === 0}
              className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {redeliveringAll ? 'Redelivering…' : `Redeliver undelivered (${undelivered.length})`}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map(f => (
            <button
              key={f.value || 'all'}
              type="button"
              onClick={() => setStatus(f.value)}
              className={`px-3 py-1 text-sm font-medium rounded-md border-2 ${
                status === f.value
                  ? 'bg-indigo-800 text-white border-black'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {f.label}
              {f.value && <span className="ml-1 text-xs opacity-75">({counts[f.value]})</span>}
            </button>
          ))}
          <span className="ml-auto text-sm text-gray-700">{events.length} event(s)</span>
        </div>

        {error && (
          <div className="mt-4 p-3 border-2 border-red-500 bg-red-50 text-red-700 text-sm rounded">{error}</div>
        )}

        <div className="mt-4 bg-white shadow overflow-hidden sm:rounded-lg">
          {loading && events.length === 0 ? (
            <div className="p-6 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/3 mb-3"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            </div>
          ) : (
            <PolicyEventsList
              events={events}
              showPolicy
              onEventUpdated={handleEventUpdated}
              emptyMessage={status ? `No ${status} events.` : 'No lifecycle events recorded yet. Issue a policy or run a lifecycle action to emit one.'}
            />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
