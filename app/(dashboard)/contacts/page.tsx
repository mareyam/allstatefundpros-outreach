'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import type { QualifiedContact } from '@/lib/types';

export default function ContactsPage() {
  const [contacts, setContacts] = useState<QualifiedContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/contacts?search=${encodeURIComponent(search)}`);
        if (res.ok) setContacts(await res.json());
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, [search]);

  const statusVariant: Record<string, 'success' | 'primary' | 'muted'> = {
    new: 'primary',
    contacted: 'muted',
    converted: 'success',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Qualified Contacts</h1>
          <p className="text-muted-foreground mt-1">People who responded positively to campaigns</p>
        </div>
        <Link href="/contacts/suppressions">
          <Button variant="outline">Suppression List</Button>
        </Link>
      </div>

      <div className="mb-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by phone or name..."
          className="w-full max-w-sm border border-border rounded-lg px-4 py-2 bg-background"
        />
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Name</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Reply</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Date</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : contacts.length === 0 ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">No qualified contacts yet.</td></tr>
            ) : (
              contacts.map((c) => (
                <tr key={c.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-6 py-4 font-mono text-sm">{c.phone}</td>
                  <td className="px-6 py-4 text-sm">{[c.first_name, c.last_name].filter(Boolean).join(' ') || '—'}</td>
                  <td className="px-6 py-4 text-sm max-w-xs truncate">{c.reply_body || '—'}</td>
                  <td className="px-6 py-4"><Badge variant={statusVariant[c.status]}>{c.status}</Badge></td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{c.reply_date ? new Date(c.reply_date).toLocaleDateString() : '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
