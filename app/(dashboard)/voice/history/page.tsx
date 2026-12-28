'use client';

import { useEffect, useState, useCallback } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCall } from '@/lib/types';

const outcomeVariant: Record<string, 'success' | 'destructive' | 'warning' | 'muted' | 'primary'> = {
  interested: 'success',
  not_interested: 'destructive',
  no_answer: 'warning',
  voicemail: 'muted',
  error: 'destructive',
  completed: 'primary',
};

export default function CallHistoryPage() {
  const [calls, setCalls] = useState<VoiceCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState('');
  const [filterOutcome, setFilterOutcome] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  const [modalCall, setModalCall] = useState<VoiceCall | null>(null);

  const loadCalls = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ list: 'true' });
      if (filterStatus) params.set('status', filterStatus);
      if (filterOutcome) params.set('outcome', filterOutcome);
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      const res = await fetch(`/api/voice/call?${params}`);
      if (res.ok) setCalls(await res.json());
    } catch { /* */ }
    finally { setLoading(false); }
  }, [filterStatus, filterOutcome, filterFrom, filterTo]);

  useEffect(() => { loadCalls(); }, [loadCalls]);

  async function handleSync() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch('/api/voice/call?sync=true');
      const data = await res.json();
      setSyncResult(`Synced ${data.synced} of ${data.total ?? 0} pending calls`);
      await loadCalls();
    } catch {
      setSyncResult('Sync failed');
    }
    finally { setSyncing(false); }
  }

  function clearFilters() {
    setFilterStatus('');
    setFilterOutcome('');
    setFilterFrom('');
    setFilterTo('');
  }

  const hasFilters = filterStatus || filterOutcome || filterFrom || filterTo;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Call History</h1>
          <p className="text-muted-foreground mt-1">All Voice AI call records</p>
        </div>
        <div className="flex items-center gap-3">
          {syncResult && (
            <span className="text-sm text-muted-foreground">{syncResult}</span>
          )}
          <Button variant="outline" onClick={handleSync} disabled={syncing}>
            {syncing ? 'Syncing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl border border-border p-4 mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Status</label>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
            className="border border-border rounded-lg px-3 py-2 bg-background text-sm min-w-[120px]">
            <option value="">All</option>
            <option value="queued">Queued</option>
            <option value="ringing">Ringing</option>
            <option value="in-progress">In Progress</option>
            <option value="ended">Ended</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Outcome</label>
          <select value={filterOutcome} onChange={(e) => setFilterOutcome(e.target.value)}
            className="border border-border rounded-lg px-3 py-2 bg-background text-sm min-w-[140px]">
            <option value="">All</option>
            <option value="completed">Completed</option>
            <option value="interested">Interested</option>
            <option value="not_interested">Not Interested</option>
            <option value="no_answer">No Answer</option>
            <option value="voicemail">Voicemail</option>
            <option value="failed">Failed</option>
            <option value="error">Error</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">From</label>
          <input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)}
            className="border border-border rounded-lg px-3 py-2 bg-background text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">To</label>
          <input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)}
            className="border border-border rounded-lg px-3 py-2 bg-background text-sm" />
        </div>
        {hasFilters && (
          <Button variant="outline" size="sm" onClick={clearFilters}>Clear</Button>
        )}
      </div>

      {/* Table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Name</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Outcome</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Duration</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Cost</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Date</th>
              <th className="px-6 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : calls.length === 0 ? (
              <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">No calls found.</td></tr>
            ) : (
              calls.map((call) => (
                <tr key={call.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-6 py-4 font-mono text-sm">{call.phone}</td>
                  <td className="px-6 py-4 text-sm">{call.name || '—'}</td>
                  <td className="px-6 py-4">
                    <Badge variant={call.status === 'ended' ? 'muted' : call.status === 'queued' ? 'warning' : 'primary'}>
                      {call.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    {call.outcome ? <Badge variant={outcomeVariant[call.outcome] || 'muted'}>{call.outcome}</Badge> : '—'}
                  </td>
                  <td className="px-6 py-4 text-sm">{call.duration_seconds ? `${call.duration_seconds}s` : '—'}</td>
                  <td className="px-6 py-4 text-sm">{call.cost != null ? `$${Number(call.cost).toFixed(2)}` : '—'}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(call.created_at).toLocaleString()}</td>
                  <td className="px-6 py-4">
                    {call.recording_url ? (
                      <button onClick={() => setModalCall(call)}
                        className="text-primary text-sm hover:underline cursor-pointer">
                        Recording
                      </button>
                    ) : call.transcript ? (
                      <button onClick={() => setModalCall(call)}
                        className="text-primary text-sm hover:underline cursor-pointer">
                        Transcript
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Recording / Transcript Modal */}
      {modalCall && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setModalCall(null)}>
          <div className="bg-card rounded-xl border border-border max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Call Details</h2>
                <p className="text-sm text-muted-foreground">{modalCall.phone} &middot; {new Date(modalCall.created_at).toLocaleString()}</p>
              </div>
              <button onClick={() => setModalCall(null)}
                className="text-muted-foreground hover:text-foreground text-xl px-2 cursor-pointer">&times;</button>
            </div>

            <div className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
              {/* Call Info */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground block">Status</span>
                  <span className="font-medium">{modalCall.status}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Outcome</span>
                  <span className="font-medium">{modalCall.outcome || '—'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Duration</span>
                  <span className="font-medium">{modalCall.duration_seconds ? `${modalCall.duration_seconds}s` : '—'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Cost</span>
                  <span className="font-medium">{modalCall.cost != null ? `$${Number(modalCall.cost).toFixed(2)}` : '—'}</span>
                </div>
              </div>

              {modalCall.ended_reason && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Ended Reason:</span>{' '}
                  <span>{modalCall.ended_reason}</span>
                </div>
              )}

              {/* Audio Player */}
              {modalCall.recording_url && (
                <div>
                  <h3 className="text-sm font-medium mb-2">Recording</h3>
                  <audio controls className="w-full" src={modalCall.recording_url}>
                    Your browser does not support the audio element.
                  </audio>
                </div>
              )}

              {/* Transcript */}
              {modalCall.transcript ? (
                <div>
                  <h3 className="text-sm font-medium mb-2">Transcript</h3>
                  <div className="bg-muted/30 rounded-lg p-4 text-sm whitespace-pre-wrap max-h-64 overflow-y-auto font-mono leading-relaxed">
                    {modalCall.transcript}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No transcript available for this call.</p>
              )}
            </div>

            <div className="px-6 py-3 border-t border-border flex justify-end">
              <Button variant="outline" onClick={() => setModalCall(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
