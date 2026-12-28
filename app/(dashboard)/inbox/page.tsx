'use client';

import { useEffect, useState } from 'react';
import Badge from '@/components/ui/Badge';
import type { SmsReply } from '@/lib/types';

const classVariant: Record<string, 'success' | 'destructive' | 'warning' | 'primary' | 'muted'> = {
  interested: 'success',
  not_interested: 'destructive',
  stop: 'destructive',
  question: 'warning',
  other: 'muted',
};

export default function InboxPage() {
  const [replies, setReplies] = useState<SmsReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    async function load() {
      try {
        const url = filter === 'all' ? '/api/sms/webhook?list=true' : `/api/sms/webhook?list=true&classification=${filter}`;
        const res = await fetch(url);
        if (res.ok) setReplies(await res.json());
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, [filter]);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">SMS Inbox</h1>
        <p className="text-muted-foreground mt-1">Incoming replies from campaigns</p>
      </div>

      <div className="flex gap-2 mb-6">
        {['all', 'interested', 'not_interested', 'stop', 'question', 'other'].map((f) => (
          <button
            key={f}
            onClick={() => { setFilter(f); setLoading(true); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === f ? 'bg-primary text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {f === 'all' ? 'All' : f.replace('_', ' ')}
          </button>
        ))}
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Reply</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Classification</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Method</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Received</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : replies.length === 0 ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">No replies yet.</td></tr>
            ) : (
              replies.map((r) => (
                <tr key={r.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-6 py-4 font-mono text-sm">{r.phone}</td>
                  <td className="px-6 py-4 text-sm max-w-md">{r.body}</td>
                  <td className="px-6 py-4"><Badge variant={classVariant[r.classification]}>{r.classification}</Badge></td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{r.classified_by}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(r.created_at).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
