'use client';

import { useEffect, useState } from 'react';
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

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/voice/call?list=true');
        if (res.ok) setCalls(await res.json());
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Call History</h1>
        <p className="text-muted-foreground mt-1">All Voice AI call records</p>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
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
              <tr><td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : calls.length === 0 ? (
              <tr><td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">No calls yet.</td></tr>
            ) : (
              calls.map((call) => (
                <tr key={call.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-6 py-4 font-mono text-sm">{call.phone}</td>
                  <td className="px-6 py-4 text-sm">{call.status}</td>
                  <td className="px-6 py-4">
                    {call.outcome ? <Badge variant={outcomeVariant[call.outcome]}>{call.outcome}</Badge> : '—'}
                  </td>
                  <td className="px-6 py-4 text-sm">{call.duration_seconds ? `${call.duration_seconds}s` : '—'}</td>
                  <td className="px-6 py-4 text-sm">{call.cost ? `$${call.cost.toFixed(2)}` : '—'}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(call.created_at).toLocaleString()}</td>
                  <td className="px-6 py-4">
                    {call.recording_url && (
                      <a href={call.recording_url} target="_blank" rel="noopener noreferrer" className="text-primary text-sm hover:underline">
                        Recording
                      </a>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
