'use client';

import { useEffect, useState } from 'react';
import Badge from '@/components/ui/Badge';
import type { SmsSuppression } from '@/lib/types';

export default function SuppressionsPage() {
  const [suppressions, setSuppressions] = useState<SmsSuppression[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/contacts?type=suppressions');
        if (res.ok) {
          const json = await res.json();
          setSuppressions(json.data || []);
        }
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Suppression List</h1>
        <p className="text-muted-foreground mt-1">Numbers permanently blocked from future campaigns</p>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Reason</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Date Added</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : suppressions.length === 0 ? (
              <tr><td colSpan={3} className="px-6 py-12 text-center text-muted-foreground">No suppressions yet.</td></tr>
            ) : (
              suppressions.map((s) => (
                <tr key={s.id} className="border-b border-border">
                  <td className="px-6 py-4 font-mono text-sm">{s.phone}</td>
                  <td className="px-6 py-4"><Badge variant="destructive">{s.reason}</Badge></td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(s.created_at).toLocaleDateString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
