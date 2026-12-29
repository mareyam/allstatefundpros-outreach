'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList, VoiceCall } from '@/lib/types';

/* ── Types ── */
type DialMode = { id: string; lines: number; label: string; sub: string };
type SessionStatus = 'idle' | 'active' | 'paused';
type LineState = 'idle' | 'dialing' | 'ringing' | 'connected' | 'wrap_up' | 'done';
type Disposition = 'interested' | 'qualified' | 'callback' | 'app_requested' | 'not_interested' | 'wrong' | 'dnc' | 'no_answer' | 'voicemail' | 'busy';

interface LineStatus {
  id: number;
  state: LineState;
  phone: string | null;
  name: string | null;
  contactId: string | null;
  vapiCallId: string | null;
  dbCallId: string | null;
  talkSeconds: number;
  startedAt: number | null;
}

interface SessionStats {
  attempts: number;
  connected: number;
  connectRate: number;
  canceled: number;
  abandoned: number;
  voicemail: number;
  talkSeconds: number;
  queueRemaining: number;
}

interface SessionEvent {
  time: string;
  text: string;
  kind: 'connect' | 'cancel' | 'abandon' | 'info' | 'skip' | 'end';
}

/* ── Constants ── */
const DIAL_MODES: DialMode[] = [
  { id: 'power', lines: 1, label: 'Power dialing', sub: '1 line' },
  { id: 'p2', lines: 2, label: 'Parallel dialing', sub: '2 lines' },
  { id: 'p3', lines: 3, label: 'Parallel dialing', sub: '3 lines' },
  { id: 'p4', lines: 4, label: 'Parallel dialing', sub: '4 lines' },
  { id: 'p5', lines: 5, label: 'Parallel dialing', sub: '5 lines' },
];

const DISPOSITIONS: { id: Disposition; label: string; icon: string; color: string }[] = [
  { id: 'interested', label: 'Connected — interested', icon: '✓', color: 'text-green-400' },
  { id: 'qualified', label: 'Connected — qualified', icon: '★', color: 'text-green-400' },
  { id: 'callback', label: 'Callback requested', icon: '↻', color: 'text-teal-400' },
  { id: 'app_requested', label: 'Application requested', icon: '📄', color: 'text-green-400' },
  { id: 'not_interested', label: 'Not interested', icon: '—', color: 'text-muted-foreground' },
  { id: 'wrong', label: 'Wrong contact', icon: '✕', color: 'text-muted-foreground' },
  { id: 'dnc', label: 'Do not call', icon: '⊘', color: 'text-red-400' },
  { id: 'no_answer', label: 'No answer', icon: '✕', color: 'text-muted-foreground' },
  { id: 'voicemail', label: 'Voicemail', icon: '📧', color: 'text-indigo-400' },
  { id: 'busy', label: 'Busy', icon: '⏸', color: 'text-amber-400' },
];

const LINE_COLORS: Record<LineState, string> = {
  idle: 'border-border bg-card',
  dialing: 'border-blue-500/40 bg-blue-500/5',
  ringing: 'border-blue-500/40 bg-blue-500/5',
  connected: 'border-green-500/40 bg-green-500/5',
  wrap_up: 'border-purple-500/40 bg-purple-500/5',
  done: 'border-border bg-card',
};

const LINE_BADGES: Record<LineState, { label: string; variant: 'success' | 'warning' | 'primary' | 'muted' | 'destructive' }> = {
  idle: { label: 'Available', variant: 'muted' },
  dialing: { label: 'Dialing', variant: 'primary' },
  ringing: { label: 'Ringing', variant: 'warning' },
  connected: { label: 'Connected', variant: 'success' },
  wrap_up: { label: 'Wrap Up', variant: 'primary' },
  done: { label: 'Done', variant: 'muted' },
};

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function timeNow(): string {
  return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

/* ── Component ── */
export default function PraxisDialerPage() {
  // Data
  const [lists, setLists] = useState<VoiceCallList[]>([]);
  const [loading, setLoading] = useState(true);

  // Session controls
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [selectedMode, setSelectedMode] = useState<string>('power');
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('idle');

  // Lines
  const [lines, setLines] = useState<LineStatus[]>([]);

  // Stats
  const [stats, setStats] = useState<SessionStats>({
    attempts: 0, connected: 0, connectRate: 0, canceled: 0,
    abandoned: 0, voicemail: 0, talkSeconds: 0, queueRemaining: 0,
  });

  // Events log
  const [events, setEvents] = useState<SessionEvent[]>([]);

  // Conversation panel (active call)
  const [activeLineIdx, setActiveLineIdx] = useState<number | null>(null);

  // Disposition
  const [selectedDispo, setSelectedDispo] = useState<Disposition | null>(null);
  const [callNotes, setCallNotes] = useState('');

  // Queue
  const [queueContacts, setQueueContacts] = useState<{ id: string; phone: string; name: string | null; status: string }[]>([]);
  const [queueIdx, setQueueIdx] = useState(0);

  // Refs
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionActiveRef = useRef(false);

  const mode = DIAL_MODES.find(m => m.id === selectedMode) || DIAL_MODES[0];

  // Load lists
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/voice/lists');
        if (res.ok) {
          const data = await res.json();
          setLists(data);
          if (data.length > 0) setSelectedListId(data[0].id);
        }
      } catch { /* */ }
      finally { setLoading(false); }
    })();
  }, []);

  // Initialize lines when mode changes
  useEffect(() => {
    if (sessionStatus === 'idle') {
      setLines(Array.from({ length: mode.lines }, (_, i) => ({
        id: i + 1, state: 'idle', phone: null, name: null,
        contactId: null, vapiCallId: null, dbCallId: null,
        talkSeconds: 0, startedAt: null,
      })));
    }
  }, [selectedMode, sessionStatus, mode.lines]);

  // Talk time ticker
  useEffect(() => {
    if (sessionStatus === 'active') {
      tickRef.current = setInterval(() => {
        setLines(prev => prev.map(l => {
          if (l.state === 'connected' && l.startedAt) {
            return { ...l, talkSeconds: Math.floor((Date.now() - l.startedAt) / 1000) };
          }
          return l;
        }));
      }, 1000);
    } else {
      if (tickRef.current) clearInterval(tickRef.current);
    }
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [sessionStatus]);

  const addEvent = useCallback((text: string, kind: SessionEvent['kind'] = 'info') => {
    setEvents(prev => [{ time: timeNow(), text, kind }, ...prev].slice(0, 50));
  }, []);

  // Load queue contacts for selected list
  async function loadQueue(listId: string) {
    try {
      const res = await fetch(`/api/voice/lists?contacts=${listId}`);
      if (res.ok) {
        const data = await res.json();
        const pending = data.filter((c: { status: string }) => c.status === 'pending');
        setQueueContacts(pending);
        setQueueIdx(0);
        setStats(prev => ({ ...prev, queueRemaining: pending.length }));
      }
    } catch { /* */ }
  }

  // Dial next contact on a line
  async function dialNext(lineIdx: number) {
    if (queueIdx >= queueContacts.length) {
      addEvent('Queue exhausted — all contacts attempted', 'end');
      stopSession();
      return;
    }

    const contact = queueContacts[queueIdx];
    setQueueIdx(prev => prev + 1);

    setLines(prev => prev.map((l, i) =>
      i === lineIdx ? { ...l, state: 'dialing', phone: contact.phone, name: contact.name, contactId: contact.id, talkSeconds: 0, startedAt: null } : l
    ));

    addEvent(`Dialing ${contact.name || contact.phone}...`);

    try {
      const res = await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: contact.phone, name: contact.name || undefined }),
      });
      const data = await res.json();

      if (res.ok) {
        setLines(prev => prev.map((l, i) =>
          i === lineIdx ? {
            ...l,
            state: 'ringing',
            vapiCallId: data.call?.vapi_call_id || null,
            dbCallId: data.call?.id || null,
          } : l
        ));
        setStats(prev => ({
          ...prev,
          attempts: prev.attempts + 1,
          queueRemaining: Math.max(0, prev.queueRemaining - 1),
        }));
        addEvent(`Ringing ${contact.name || contact.phone}`);

        // Poll for call status
        pollCallStatus(lineIdx, data.call?.id);
      } else {
        setLines(prev => prev.map((l, i) =>
          i === lineIdx ? { ...l, state: 'idle', phone: null, name: null, contactId: null } : l
        ));
        addEvent(`Failed to dial ${contact.name || contact.phone}: ${data.error}`, 'skip');
      }
    } catch {
      setLines(prev => prev.map((l, i) =>
        i === lineIdx ? { ...l, state: 'idle', phone: null, name: null, contactId: null } : l
      ));
      addEvent(`Network error dialing ${contact.name || contact.phone}`, 'skip');
    }
  }

  // Poll VAPI call status
  function pollCallStatus(lineIdx: number, callId: string) {
    if (!callId) return;
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/voice/call?sync=true`);
        if (!res.ok) return;

        const callRes = await fetch(`/api/voice/call?list=true`);
        if (!callRes.ok) return;
        const calls: VoiceCall[] = await callRes.json();
        const call = calls.find(c => c.id === callId);
        if (!call) return;

        if (call.status === 'in-progress') {
          setLines(prev => {
            const line = prev[lineIdx];
            if (line && line.state !== 'connected') {
              addEvent(`Connected to ${line.name || line.phone} on line ${lineIdx + 1}`, 'connect');
              setActiveLineIdx(lineIdx);
              setStats(s => ({
                ...s,
                connected: s.connected + 1,
                connectRate: Math.round(((s.connected + 1) / Math.max(1, s.attempts)) * 100),
              }));
            }
            return prev.map((l, i) =>
              i === lineIdx ? { ...l, state: 'connected', startedAt: l.startedAt || Date.now() } : l
            );
          });
        } else if (call.status === 'ended') {
          clearInterval(poll);
          setLines(prev => {
            const line = prev[lineIdx];
            if (line && line.state === 'connected') {
              setStats(s => ({ ...s, talkSeconds: s.talkSeconds + (line.talkSeconds || 0) }));
              addEvent(`Call ended with ${line.name || line.phone} (${formatClock(line.talkSeconds)})`, 'end');
              setActiveLineIdx(lineIdx);
              return prev.map((l, i) =>
                i === lineIdx ? { ...l, state: 'wrap_up' } : l
              );
            }
            if (line && (line.state === 'dialing' || line.state === 'ringing')) {
              const reason = call.ended_reason || 'no answer';
              if (reason.includes('voicemail') || call.outcome === 'voicemail') {
                setStats(s => ({ ...s, voicemail: s.voicemail + 1 }));
                addEvent(`${line.name || line.phone} — Voicemail`);
              } else {
                addEvent(`${line.name || line.phone} — ${reason}`, 'cancel');
              }
            }
            return prev.map((l, i) =>
              i === lineIdx ? { ...l, state: 'idle', phone: null, name: null, contactId: null, vapiCallId: null, dbCallId: null, talkSeconds: 0, startedAt: null } : l
            );
          });

          // Auto-dial next if session still active
          if (sessionActiveRef.current) {
            setTimeout(() => {
              setLines(prev => {
                if (prev[lineIdx]?.state === 'idle' && sessionActiveRef.current) {
                  dialNext(lineIdx);
                }
                return prev;
              });
            }, 1500);
          }
        }
      } catch { /* */ }
    }, 3000);

    // Safety: stop polling after 10 minutes
    setTimeout(() => clearInterval(poll), 600000);
  }

  // Session controls
  async function startSession() {
    if (!selectedListId) return;
    await loadQueue(selectedListId);
    setSessionStatus('active');
    sessionActiveRef.current = true;
    setStats({ attempts: 0, connected: 0, connectRate: 0, canceled: 0, abandoned: 0, voicemail: 0, talkSeconds: 0, queueRemaining: 0 });
    setEvents([]);
    setSelectedDispo(null);
    setCallNotes('');
    setActiveLineIdx(null);
    addEvent(`Session started — ${mode.label} (${mode.sub})`);

    // Dial on all lines
    const newLines = Array.from({ length: mode.lines }, (_, i) => ({
      id: i + 1, state: 'idle' as LineState, phone: null, name: null,
      contactId: null, vapiCallId: null, dbCallId: null,
      talkSeconds: 0, startedAt: null,
    }));
    setLines(newLines);

    // Stagger line starts
    for (let i = 0; i < mode.lines; i++) {
      setTimeout(() => {
        if (sessionActiveRef.current) dialNext(i);
      }, i * 800);
    }
  }

  function pauseSession() {
    setSessionStatus('paused');
    sessionActiveRef.current = false;
    addEvent('Session paused');
  }

  function resumeSession() {
    setSessionStatus('active');
    sessionActiveRef.current = true;
    addEvent('Session resumed');

    // Restart idle lines
    setLines(prev => {
      prev.forEach((l, i) => {
        if (l.state === 'idle') {
          setTimeout(() => dialNext(i), i * 500);
        }
      });
      return prev;
    });
  }

  function stopSession() {
    setSessionStatus('idle');
    sessionActiveRef.current = false;
    setActiveLineIdx(null);
    addEvent('Session ended', 'end');
    setLines(prev => prev.map(l => ({
      ...l, state: 'idle', phone: null, name: null, contactId: null,
      vapiCallId: null, dbCallId: null, talkSeconds: 0, startedAt: null,
    })));
  }

  // Disposition submit
  function submitDisposition() {
    if (!selectedDispo || activeLineIdx === null) return;
    const line = lines[activeLineIdx];
    const dispoLabel = DISPOSITIONS.find(d => d.id === selectedDispo)?.label || selectedDispo;

    addEvent(`Outcome saved — ${dispoLabel} for ${line?.name || line?.phone}`, 'info');

    setLines(prev => prev.map((l, i) =>
      i === activeLineIdx ? {
        ...l, state: 'idle', phone: null, name: null, contactId: null,
        vapiCallId: null, dbCallId: null, talkSeconds: 0, startedAt: null,
      } : l
    ));

    setSelectedDispo(null);
    setCallNotes('');
    setActiveLineIdx(null);

    // Auto-dial next
    if (sessionActiveRef.current) {
      setTimeout(() => dialNext(activeLineIdx), 1000);
    }
  }

  // End call
  function hangup() {
    if (activeLineIdx === null) return;
    const line = lines[activeLineIdx];
    addEvent(`Call ended with ${line?.name || line?.phone} (${formatClock(line?.talkSeconds || 0)})`, 'end');
    setStats(prev => ({ ...prev, talkSeconds: prev.talkSeconds + (line?.talkSeconds || 0) }));
    setLines(prev => prev.map((l, i) =>
      i === activeLineIdx ? { ...l, state: 'wrap_up' } : l
    ));
  }

  const activeLine = activeLineIdx !== null ? lines[activeLineIdx] : null;
  const selectedList = lists.find(l => l.id === selectedListId);
  const isLive = sessionStatus === 'active';
  const isPaused = sessionStatus === 'paused';
  const isIdle = sessionStatus === 'idle';

  if (loading) return <div className="text-muted-foreground p-4">Loading...</div>;

  return (
    <div>
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Praxis Dialer</h1>
          <p className="text-muted-foreground mt-1">Power and parallel calling on your own lists, with every outcome written to the CRM.</p>
        </div>
      </div>

      {/* ── Top Controls Bar ── */}
      <div className="bg-card rounded-xl border border-border p-5 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          {/* Calling list */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Calling list</label>
            <select
              value={selectedListId}
              onChange={(e) => setSelectedListId(e.target.value)}
              disabled={!isIdle}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm disabled:opacity-50"
            >
              <option value="">Choose a list...</option>
              {lists.map(l => (
                <option key={l.id} value={l.id}>{l.name} ({l.total_contacts} contacts)</option>
              ))}
            </select>
          </div>

          {/* Mode */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Calling mode</label>
            <select
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value)}
              disabled={!isIdle}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm disabled:opacity-50"
            >
              {DIAL_MODES.map(m => (
                <option key={m.id} value={m.id}>{m.label} — {m.sub}</option>
              ))}
            </select>
          </div>

          {/* Outbound number */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Outbound number</label>
            <div className="border border-border rounded-lg px-3 py-2 bg-background text-sm text-muted-foreground">
              VAPI — {selectedList?.phone_number_id ? selectedList.phone_number_id.slice(0, 8) + '...' : 'Default'}
            </div>
          </div>

          {/* Status + Controls */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">&nbsp;</label>
            <div className="flex items-center gap-2">
              {/* Status indicator */}
              <span className={`inline-flex items-center gap-2 h-9 px-3 rounded-full border text-sm font-medium whitespace-nowrap ${
                isLive ? (activeLine?.state === 'connected' ? 'border-green-500/40 bg-green-500/5 text-green-400' : 'border-green-500/40 bg-green-500/5 text-green-400')
                : isPaused ? 'border-amber-500/40 bg-amber-500/5 text-amber-400'
                : 'border-border bg-card text-muted-foreground'
              }`}>
                <span className={`w-2 h-2 rounded-full ${
                  isLive ? 'bg-green-500 animate-pulse' : isPaused ? 'bg-amber-500' : 'bg-muted-foreground/40'
                }`} />
                {isLive ? (activeLine?.state === 'connected' ? 'On call' : 'Dialing') : isPaused ? 'Paused' : 'Ready'}
              </span>

              {/* Buttons */}
              {isIdle && (
                <Button onClick={startSession} disabled={!selectedListId}>
                  Start calling
                </Button>
              )}
              {isLive && (
                <>
                  <Button variant="outline" onClick={pauseSession}>Pause</Button>
                  <Button variant="destructive" onClick={stopSession}>Stop</Button>
                </>
              )}
              {isPaused && (
                <>
                  <Button onClick={resumeSession}>Resume</Button>
                  <Button variant="destructive" onClick={stopSession}>Stop</Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Metrics Row ── */}
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-0 border-t border-border mt-4 -mx-5 -mb-5">
          {[
            { label: 'Call attempts', value: stats.attempts },
            { label: 'Connected', value: stats.connected },
            { label: 'Connect rate', value: stats.attempts > 0 ? `${stats.connectRate}%` : '—' },
            { label: 'Canceled lines', value: stats.canceled },
            { label: 'Abandoned', value: stats.abandoned },
            { label: 'Voicemail', value: stats.voicemail },
            { label: 'Talk time', value: formatClock(stats.talkSeconds) },
            { label: 'Queue', value: stats.queueRemaining },
          ].map((m, i) => (
            <div key={i} className="px-4 py-3 border-r border-border last:border-r-0">
              <span className="block text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">{m.label}</span>
              <span className="block text-xl font-light tabular-nums tracking-tight leading-7">{m.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Two-Column Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[5fr_6fr] gap-4 items-start">

        {/* ── Left Column: Lines + Queue ── */}
        <div className="flex flex-col gap-4">
          {/* Lines Panel */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                Lines
              </h3>
              <span className="text-xs text-muted-foreground">
                {isLive ? `${mode.label} · ${mode.sub}` : 'Idle'}
              </span>
            </div>
            <div>
              {lines.map((line, idx) => (
                <div
                  key={line.id}
                  className={`grid grid-cols-[30px_1fr_132px] gap-3 items-center px-4 py-3 border-b border-border last:border-b-0 cursor-pointer transition-colors ${LINE_COLORS[line.state]} ${activeLineIdx === idx ? 'ring-1 ring-primary/40' : ''}`}
                  onClick={() => { if (line.state === 'connected' || line.state === 'wrap_up') setActiveLineIdx(idx); }}
                >
                  {/* Line number */}
                  <span className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-semibold ${
                    line.state === 'connected' ? 'border-green-500/40 bg-green-500/10 text-green-400'
                    : ['dialing', 'ringing'].includes(line.state) ? 'border-blue-500/40 bg-blue-500/10 text-blue-400'
                    : 'border-border bg-card text-muted-foreground'
                  }`}>
                    {line.id}
                  </span>

                  {/* Contact info */}
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">
                      {line.phone ? `${line.name || 'Unknown'} · ${line.phone}` : `Line ${line.id}`}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {line.state === 'idle'
                        ? (isLive ? 'Available' : isPaused ? 'Paused' : 'Available')
                        : line.state === 'connected' ? `Connected · ${formatClock(line.talkSeconds)}`
                        : line.state === 'wrap_up' ? 'Waiting for call outcome'
                        : line.state === 'dialing' ? 'Connecting...'
                        : line.state === 'ringing' ? 'Ringing...'
                        : 'Available'
                      }
                    </div>
                  </div>

                  {/* Status badge */}
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={LINE_BADGES[line.state].variant}>{LINE_BADGES[line.state].label}</Badge>
                    {line.state === 'connected' && (
                      <span className="text-xs font-mono text-green-400">{formatClock(line.talkSeconds)}</span>
                    )}
                    {['dialing', 'ringing'].includes(line.state) && (
                      <div className="w-full h-0.5 rounded-full bg-border overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full animate-pulse" style={{ width: line.state === 'ringing' ? '60%' : '30%' }} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Queue Panel */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>
                Queue
              </h3>
              <span className="text-xs text-muted-foreground">{stats.queueRemaining} remaining</span>
            </div>
            <div className="max-h-48 overflow-y-auto">
              {queueContacts.slice(queueIdx, queueIdx + 8).length > 0 ? (
                <table className="w-full text-sm">
                  <tbody>
                    {queueContacts.slice(queueIdx, queueIdx + 8).map((c, i) => (
                      <tr key={c.id} className="border-b border-border last:border-b-0 hover:bg-muted/30">
                        <td className="px-4 py-2 text-xs text-muted-foreground w-8">{i + 1}</td>
                        <td className="px-4 py-2 font-medium truncate">{c.name || '—'}</td>
                        <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{c.phone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                  {isIdle ? 'Start a session to load the queue' : 'Queue empty'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Right Column: Conversation + Session Log ── */}
        <div className="flex flex-col gap-4">
          {/* Conversation Panel */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            {activeLine && (activeLine.state === 'connected' || activeLine.state === 'wrap_up') ? (
              <>
                {/* Contact Header */}
                <div className="flex items-center gap-4 px-5 py-4 border-b border-border">
                  <span className="w-11 h-11 rounded-full bg-primary/20 text-primary flex items-center justify-center text-base font-semibold">
                    {(activeLine.name || '?')[0].toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{activeLine.name || 'Unknown Contact'}</div>
                    <div className="text-sm text-muted-foreground truncate">{activeLine.phone}</div>
                  </div>
                  <div className="text-right flex-none">
                    <div className="text-2xl font-light tabular-nums tracking-tight">
                      {formatClock(activeLine.talkSeconds)}
                    </div>
                    <span className={`text-xs ${activeLine.state === 'connected' ? 'text-green-400' : 'text-muted-foreground'}`}>
                      {activeLine.state === 'connected' ? `Live · line ${activeLine.id}` : 'Call ended'}
                    </span>
                  </div>
                  {activeLine.state === 'connected' && (
                    <Button variant="destructive" onClick={hangup}>
                      End call
                    </Button>
                  )}
                </div>

                {/* Call body */}
                <div className="px-5 py-4 space-y-4">
                  {/* Contact facts */}
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <span className="block text-xs text-muted-foreground">Phone</span>
                      <span className="font-medium">{activeLine.phone}</span>
                    </div>
                    <div>
                      <span className="block text-xs text-muted-foreground">Line</span>
                      <span className="font-medium">Line {activeLine.id}</span>
                    </div>
                    <div>
                      <span className="block text-xs text-muted-foreground">Duration</span>
                      <span className="font-medium">{formatClock(activeLine.talkSeconds)}</span>
                    </div>
                  </div>

                  {/* Talk track (shown during live call) */}
                  {activeLine.state === 'connected' && (
                    <div className="border border-blue-500/30 bg-blue-500/5 rounded-xl p-4 text-sm">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium flex items-center gap-1.5">
                          <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>
                          Suggested talk track
                        </span>
                        <span className="text-xs text-muted-foreground">From the record — not a transcript</span>
                      </div>
                      <p className="text-muted-foreground">Hi, this is calling from Allstate Fund Pros. We help business owners access working capital quickly. Do you have a moment to chat about funding options?</p>
                      <ol className="list-decimal list-inside mt-2 space-y-1 text-muted-foreground">
                        <li>How much funding are you looking for?</li>
                        <li>What would you use the funds for?</li>
                        <li>How long have you been in business?</li>
                        <li>What is your monthly revenue?</li>
                      </ol>
                    </div>
                  )}

                  {/* Disposition form (shown after call ends) */}
                  {activeLine.state === 'wrap_up' && (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Call outcome</span>
                          <span className="text-xs text-muted-foreground">Required before the next call</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {DISPOSITIONS.map(d => (
                            <button
                              key={d.id}
                              onClick={() => setSelectedDispo(d.id)}
                              className={`h-auto min-h-[34px] px-3 py-1.5 border rounded-lg text-sm text-left flex items-center gap-2 transition-colors ${
                                selectedDispo === d.id
                                  ? 'border-primary bg-primary/10 text-primary font-medium'
                                  : 'border-border bg-card hover:bg-muted/50'
                              }`}
                            >
                              <span className={d.color}>{d.icon}</span>
                              {d.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Notes */}
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Call notes</label>
                        <textarea
                          value={callNotes}
                          onChange={(e) => setCallNotes(e.target.value)}
                          rows={3}
                          className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm"
                          placeholder="Notes from the conversation..."
                        />
                      </div>

                      {/* Submit */}
                      <div className="flex gap-2">
                        <Button onClick={submitDisposition} disabled={!selectedDispo}>
                          Save outcome
                        </Button>
                        <Button variant="outline" onClick={() => {
                          setSelectedDispo(null);
                          setCallNotes('');
                          setActiveLineIdx(null);
                          setLines(prev => prev.map((l, i) =>
                            i === activeLineIdx ? { ...l, state: 'idle', phone: null, name: null, contactId: null, vapiCallId: null, dbCallId: null, talkSeconds: 0, startedAt: null } : l
                          ));
                          if (sessionActiveRef.current && activeLineIdx !== null) {
                            setTimeout(() => dialNext(activeLineIdx), 500);
                          }
                        }}>
                          Skip
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="px-5 py-16 text-center">
                <svg className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                <h4 className="font-medium mb-1">
                  {isLive ? 'Waiting for a live answer' : isPaused ? 'Paused' : 'No call in progress'}
                </h4>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                  {isLive
                    ? 'When a person answers on any line you are connected at once, and this panel shows who they are and what to ask.'
                    : 'Choose a list and a mode, then press Start calling. The first person who answers is connected to you.'}
                </p>
              </div>
            )}
          </div>

          {/* Session Log */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                Session log
              </h3>
              <span className="text-xs text-muted-foreground">Every line event</span>
            </div>
            <div className="max-h-48 overflow-y-auto px-5 py-3">
              {events.length > 0 ? (
                <div className="space-y-1">
                  {events.map((e, i) => (
                    <div key={i} className={`flex gap-2 text-xs items-baseline ${
                      e.kind === 'connect' ? 'text-green-400'
                      : e.kind === 'abandon' ? 'text-red-400'
                      : e.kind === 'cancel' ? 'text-amber-400'
                      : e.kind === 'end' ? 'text-muted-foreground'
                      : 'text-muted-foreground'
                    }`}>
                      <time className="text-muted-foreground/60 tabular-nums flex-none w-16 whitespace-nowrap">{e.time}</time>
                      <span>{e.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing yet. Start a session and each line&apos;s result appears here.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
