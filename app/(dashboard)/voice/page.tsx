'use client';

import { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList, VoiceCallListContact } from '@/lib/types';

export default function VoiceDialerPage() {
  const [lists, setLists] = useState<VoiceCallList[]>([]);
  const [activeList, setActiveList] = useState<VoiceCallList | null>(null);
  const [currentContact, setCurrentContact] = useState<VoiceCallListContact | null>(null);
  const [calling, setCalling] = useState(false);
  const [callStatus, setCallStatus] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/voice/lists');
        if (res.ok) {
          const data = await res.json();
          setLists(data);
          const active = data.find((l: VoiceCallList) => l.status === 'active');
          if (active) setActiveList(active);
        }
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  async function dialNext() {
    if (!activeList) return;
    setCalling(true);
    setCallStatus('Dialing...');
    try {
      const res = await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: activeList.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentContact(data.contact);
        setCallStatus(data.callStatus || 'Ringing');
      } else {
        const err = await res.json();
        setCallStatus(err.error || 'Failed to dial');
      }
    } catch {
      setCallStatus('Connection error');
    } finally {
      setCalling(false);
    }
  }

  async function stopCalling() {
    if (!activeList) return;
    try {
      await fetch(`/api/voice/lists`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: activeList.id, status: 'paused' }),
      });
      setCallStatus('Stopped');
      setActiveList({ ...activeList, status: 'paused' });
    } catch { /* */ }
  }

  if (loading) return <div className="text-muted-foreground">Loading...</div>;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Voice AI Dialer</h1>
        <p className="text-muted-foreground mt-1">Make outbound AI-powered calls</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-card rounded-xl border border-border p-6">
            <h2 className="text-lg font-semibold mb-4">Call Controls</h2>

            {!activeList ? (
              <div className="text-center py-12 text-muted-foreground">
                <p>No active calling list selected.</p>
                <p className="text-sm mt-2">Go to Calling Lists to create or activate one.</p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{activeList.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {activeList.completed_calls} / {activeList.total_contacts} calls completed
                    </p>
                  </div>
                  <Badge variant={activeList.status === 'active' ? 'success' : 'warning'}>
                    {activeList.status}
                  </Badge>
                </div>

                <div className="w-full bg-muted rounded-full h-3">
                  <div
                    className="bg-primary h-3 rounded-full transition-all"
                    style={{ width: `${activeList.total_contacts ? (activeList.completed_calls / activeList.total_contacts) * 100 : 0}%` }}
                  />
                </div>

                {currentContact && (
                  <div className="bg-muted rounded-lg p-4">
                    <p className="text-sm text-muted-foreground">Currently calling:</p>
                    <p className="font-medium font-mono">{currentContact.phone}</p>
                    {currentContact.name && <p className="text-sm">{currentContact.name}</p>}
                    <p className="text-sm text-primary mt-1">{callStatus}</p>
                  </div>
                )}

                <div className="flex gap-3">
                  <Button onClick={dialNext} disabled={calling || activeList.status === 'completed'} className="flex-1">
                    {calling ? 'Dialing...' : 'Dial Next'}
                  </Button>
                  <Button variant="destructive" onClick={stopCalling} disabled={!calling}>
                    Stop
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="bg-card rounded-xl border border-border p-6">
            <h2 className="text-lg font-semibold mb-4">Calling Lists</h2>
            {lists.length === 0 ? (
              <p className="text-sm text-muted-foreground">No calling lists yet.</p>
            ) : (
              <div className="space-y-3">
                {lists.map((list) => (
                  <button
                    key={list.id}
                    onClick={() => setActiveList(list)}
                    className={`w-full text-left rounded-lg p-3 transition-colors ${
                      activeList?.id === list.id ? 'bg-primary/10 border border-primary' : 'bg-muted hover:bg-muted/80'
                    }`}
                  >
                    <p className="font-medium text-sm">{list.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {list.completed_calls}/{list.total_contacts} calls
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
