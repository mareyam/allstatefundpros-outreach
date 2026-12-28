'use client';

import { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList } from '@/lib/types';

interface LineStatus {
  id: number;
  label: string;
  status: 'available' | 'in_call' | 'ringing' | 'wrap_up';
  phone?: string;
  name?: string;
  duration?: number;
}

interface CallStats {
  totalRecords: number;
  convertedOrClosed: number;
  callAttempts: number;
  uniqueRecords: number;
  connected: number;
  liveConversations: number;
  connectRate: number | null;
  canceledLines: number;
  abandoned: number;
  voicemail: number;
  talkTimeSeconds: number;
  qualified: number;
  callbacks: number;
  skippedIneligible: number;
}

const defaultStats: CallStats = {
  totalRecords: 0,
  convertedOrClosed: 0,
  callAttempts: 0,
  uniqueRecords: 0,
  connected: 0,
  liveConversations: 0,
  connectRate: null,
  canceledLines: 0,
  abandoned: 0,
  voicemail: 0,
  talkTimeSeconds: 0,
  qualified: 0,
  callbacks: 0,
  skippedIneligible: 0,
};

const defaultLines: LineStatus[] = [
  { id: 1, label: 'Line 1', status: 'available' },
  { id: 2, label: 'Line 2', status: 'available' },
  { id: 3, label: 'Line 3', status: 'available' },
  { id: 4, label: 'Line 4', status: 'available' },
];

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function StatusDot({ status }: { status: LineStatus['status'] }) {
  const color = {
    available: 'bg-green-500',
    in_call: 'bg-red-500',
    ringing: 'bg-yellow-500',
    wrap_up: 'bg-blue-500',
  }[status];
  return <span className={`inline-block w-2.5 h-2.5 rounded-full ${color}`} />;
}

export default function VoiceDialerPage() {
  const [lists, setLists] = useState<VoiceCallList[]>([]);
  const [activeList, setActiveList] = useState<VoiceCallList | null>(null);
  const [lines, setLines] = useState<LineStatus[]>(defaultLines);
  const [stats, setStats] = useState<CallStats>(defaultStats);
  const [calling, setCalling] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [listsRes, statsRes] = await Promise.all([
          fetch('/api/voice/lists'),
          fetch('/api/voice/stats'),
        ]);
        if (listsRes.ok) {
          const data = await listsRes.json();
          setLists(data);
          const active = data.find((l: VoiceCallList) => l.status === 'active');
          if (active) setActiveList(active);
        }
        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats(prev => ({ ...prev, ...data }));
        }
      } catch { /* */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  async function startDialing() {
    if (!activeList) return;
    setCalling(true);
    try {
      const res = await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: activeList.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setLines(prev => prev.map((l, i) =>
          i === 0 ? { ...l, status: 'ringing' as const, phone: data.contact?.phone, name: data.contact?.name } : l
        ));
      }
    } catch { /* */ }
  }

  async function stopDialing() {
    setCalling(false);
    setLines(defaultLines);
    if (activeList) {
      try {
        await fetch('/api/voice/lists', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: activeList.id, status: 'paused' }),
        });
        setActiveList({ ...activeList, status: 'paused' });
      } catch { /* */ }
    }
  }

  const allIdle = lines.every(l => l.status === 'available');

  if (loading) return <div className="text-muted-foreground p-4">Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Voice AI Dialer</h1>
          <p className="text-muted-foreground mt-1">Power and parallel calling via VAPI</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">Live calling via VAPI</span>
          {!calling ? (
            <Button onClick={startDialing} disabled={!activeList}>Start Dialing</Button>
          ) : (
            <Button variant="destructive" onClick={stopDialing}>Stop</Button>
          )}
        </div>
      </div>

      {/* Stats Bar */}
      <div className="bg-card rounded-xl border border-border p-4 mb-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
          <span className="font-semibold text-foreground">{stats.totalRecords.toLocaleString()}</span> total records
          <span className="mx-1">&middot;</span>
          <span className="font-semibold text-foreground">{stats.convertedOrClosed.toLocaleString()}</span> already converted or closed
        </div>
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-4">
          <div>
            <p className="text-2xl font-bold">{stats.callAttempts}</p>
            <p className="text-xs text-muted-foreground">Call attempts</p>
            <p className="text-xs text-muted-foreground">{stats.uniqueRecords} unique records</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{stats.connected}</p>
            <p className="text-xs text-muted-foreground">Connected</p>
            <p className="text-xs text-muted-foreground">{stats.liveConversations} live conversations</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{stats.connectRate !== null ? `${stats.connectRate}%` : '—'}</p>
            <p className="text-xs text-muted-foreground">Connect rate</p>
            <p className="text-xs text-muted-foreground">of attempts</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{stats.canceledLines}</p>
            <p className="text-xs text-muted-foreground">Canceled lines</p>
            <p className="text-xs text-muted-foreground">requeued, not counted</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{stats.abandoned}</p>
            <p className="text-xs text-muted-foreground">Abandoned</p>
            <p className="text-xs text-muted-foreground">answered, no rep free</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{stats.voicemail}</p>
            <p className="text-xs text-muted-foreground">Voicemail</p>
            <p className="text-xs text-muted-foreground">{stats.qualified} qualified</p>
          </div>
          <div>
            <p className="text-2xl font-bold">{formatTime(stats.talkTimeSeconds)}</p>
            <p className="text-xs text-muted-foreground">Talk time</p>
            <p className="text-xs text-muted-foreground">{stats.qualified} qualified &middot; {stats.callbacks} callbacks</p>
          </div>
          <div>
            <p className="text-2xl font-bold">—</p>
            <p className="text-xs text-muted-foreground">Queue</p>
            <p className="text-xs text-muted-foreground">{stats.skippedIneligible} skipped as ineligible</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Lines Panel */}
        <div className="bg-card rounded-xl border border-border p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Lines</h2>
            <Badge variant={allIdle ? 'primary' : 'success'}>{allIdle ? 'Idle' : 'Active'}</Badge>
          </div>
          <div className="space-y-3">
            {lines.map(line => (
              <div key={line.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-mono text-muted-foreground w-4">{line.id}</span>
                  <span className="text-sm font-medium">{line.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusDot status={line.status} />
                  <span className="text-xs capitalize text-muted-foreground">
                    {line.status === 'in_call' ? 'In Call' : line.status === 'wrap_up' ? 'Wrap Up' : line.status === 'ringing' ? 'Ringing' : 'Available'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Call / Currently Calling */}
        <div className="lg:col-span-2 bg-card rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">Currently Calling</h2>
          {lines.some(l => l.status !== 'available') ? (
            <div className="space-y-3">
              {lines.filter(l => l.status !== 'available').map(line => (
                <div key={line.id} className="flex items-center justify-between py-3 px-4 rounded-lg bg-muted/50 border border-border">
                  <div>
                    <p className="font-medium font-mono">{line.phone || 'Unknown'}</p>
                    {line.name && <p className="text-sm text-muted-foreground">{line.name}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusDot status={line.status} />
                    <span className="text-sm capitalize">
                      {line.status === 'in_call' ? 'Connected' : line.status === 'ringing' ? 'Ringing...' : 'Wrapping up'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No active calls</p>
              <p className="text-xs mt-1">Select a calling list and hit Start Dialing</p>
            </div>
          )}
        </div>

        {/* Calling Lists Sidebar */}
        <div className="bg-card rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">Calling Lists</h2>
          {lists.length === 0 ? (
            <p className="text-sm text-muted-foreground">No calling lists yet.</p>
          ) : (
            <div className="space-y-2">
              {lists.map(list => (
                <button
                  key={list.id}
                  onClick={() => setActiveList(list)}
                  className={`w-full text-left rounded-lg p-3 transition-colors text-sm ${
                    activeList?.id === list.id ? 'bg-primary/10 border border-primary' : 'bg-muted/50 hover:bg-muted'
                  }`}
                >
                  <p className="font-medium">{list.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-muted-foreground">{list.completed_calls}/{list.total_contacts}</span>
                    <Badge variant={list.status === 'active' ? 'success' : 'warning'}>{list.status}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
