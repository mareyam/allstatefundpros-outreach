'use client';

import { useEffect, useState } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList } from '@/lib/types';

export default function CallingListsPage() {
  const [lists, setLists] = useState<VoiceCallList[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [assistantId, setAssistantId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [csvText, setCsvText] = useState('');
  const [creating, setCreating] = useState(false);

  async function load() {
    try {
      const res = await fetch('/api/voice/lists');
      if (res.ok) setLists(await res.json());
    } catch { /* */ }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function handleCreate() {
    setCreating(true);
    try {
      const res = await fetch('/api/voice/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, assistantId, phoneNumberId, csvText }),
      });
      if (res.ok) {
        setShowCreate(false);
        setName('');
        setCsvText('');
        await load();
      }
    } catch { /* */ }
    finally { setCreating(false); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Calling Lists</h1>
          <p className="text-muted-foreground mt-1">Manage your Voice AI calling lists</p>
        </div>
        <Button onClick={() => setShowCreate(!showCreate)}>+ New List</Button>
      </div>

      {showCreate && (
        <div className="bg-card rounded-xl border border-border p-6 mb-6 max-w-2xl space-y-4">
          <h2 className="text-lg font-semibold">Create Calling List</h2>
          <div>
            <label className="block text-sm font-medium mb-1">List Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">VAPI Assistant ID</label>
            <input type="text" value={assistantId} onChange={(e) => setAssistantId(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="asst_..." />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">VAPI Phone Number ID</label>
            <input type="text" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Contacts (CSV: phone, name)</label>
            <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} rows={6}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background font-mono text-sm"
              placeholder={"phone,name\n+12125551234,John Smith\n+12125555678,Jane Doe"} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating || !name || !assistantId || !phoneNumberId}>
              {creating ? 'Creating...' : 'Create List'}
            </Button>
          </div>
        </div>
      )}

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">List Name</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Progress</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Created</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : lists.length === 0 ? (
              <tr><td colSpan={4} className="px-6 py-12 text-center text-muted-foreground">No calling lists yet.</td></tr>
            ) : (
              lists.map((list) => (
                <tr key={list.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-6 py-4 font-medium">{list.name}</td>
                  <td className="px-6 py-4">
                    <Badge variant={list.status === 'active' ? 'success' : list.status === 'paused' ? 'warning' : 'primary'}>
                      {list.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-sm">{list.completed_calls} / {list.total_contacts}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(list.created_at).toLocaleDateString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
