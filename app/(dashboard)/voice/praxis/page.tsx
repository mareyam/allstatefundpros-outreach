'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList } from '@/lib/types';

/* ── Types ── */
type SessionStatus = 'idle' | 'active' | 'paused';
type CallPhase = 'idle' | 'dialing' | 'ringing' | 'connected' | 'voicemail' | 'wrap_up' | 'no_answer' | 'error';
type Disposition = 'interested' | 'qualified' | 'callback' | 'app_requested' | 'not_interested' | 'wrong' | 'dnc' | 'no_answer' | 'voicemail' | 'busy';

interface CurrentCall {
  callSid: string;
  dbCallId: string | null;
  contactId: string;
  phone: string;
  name: string | null;
  phase: CallPhase;
  talkSeconds: number;
  startedAt: number | null;
}

interface SessionStats {
  attempts: number;
  connected: number;
  connectRate: number;
  voicemail: number;
  noAnswer: number;
  errors: number;
  talkSeconds: number;
  queueRemaining: number;
}

interface SessionEvent {
  time: string;
  text: string;
  kind: 'connect' | 'cancel' | 'info' | 'skip' | 'end' | 'vm';
}

/* ── Constants ── */
const DISPOSITIONS: { id: Disposition; label: string; icon: string; color: string }[] = [
  { id: 'interested', label: 'Interested', icon: '✓', color: 'text-green-400' },
  { id: 'qualified', label: 'Qualified', icon: '★', color: 'text-green-400' },
  { id: 'callback', label: 'Callback requested', icon: '↻', color: 'text-teal-400' },
  { id: 'app_requested', label: 'Application requested', icon: '📄', color: 'text-green-400' },
  { id: 'not_interested', label: 'Not interested', icon: '—', color: 'text-muted-foreground' },
  { id: 'wrong', label: 'Wrong contact', icon: '✕', color: 'text-muted-foreground' },
  { id: 'dnc', label: 'Do not call', icon: '⊘', color: 'text-red-400' },
  { id: 'no_answer', label: 'No answer', icon: '✕', color: 'text-muted-foreground' },
  { id: 'voicemail', label: 'Voicemail', icon: '📧', color: 'text-indigo-400' },
  { id: 'busy', label: 'Busy', icon: '⏸', color: 'text-amber-400' },
];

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

  // Import list
  const [showImport, setShowImport] = useState(false);
  const [importName, setImportName] = useState('');
  const [importCsv, setImportCsv] = useState('');
  const [importing, setImporting] = useState(false);
  const importFileRef = useRef<HTMLInputElement>(null);

  // Manual dial
  const [showManualDial, setShowManualDial] = useState(false);
  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');

  // Session
  const [selectedListId, setSelectedListId] = useState('');
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Twilio device
  const deviceRef = useRef<unknown>(null);
  const connectionRef = useRef<unknown>(null);
  const [micPermission, setMicPermission] = useState<'pending' | 'granted' | 'denied'>('pending');

  // Current call
  const [currentCall, setCurrentCall] = useState<CurrentCall | null>(null);

  // Stats
  const [stats, setStats] = useState<SessionStats>({
    attempts: 0, connected: 0, connectRate: 0, voicemail: 0,
    noAnswer: 0, errors: 0, talkSeconds: 0, queueRemaining: 0,
  });

  // Events
  const [events, setEvents] = useState<SessionEvent[]>([]);

  // Disposition
  const [selectedDispo, setSelectedDispo] = useState<Disposition | null>(null);
  const [callNotes, setCallNotes] = useState('');

  // Refs for state access in callbacks
  const sessionActiveRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);
  const selectedListIdRef = useRef('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const addEvent = useCallback((text: string, kind: SessionEvent['kind'] = 'info') => {
    setEvents(prev => [{ time: timeNow(), text, kind }, ...prev].slice(0, 50));
  }, []);

  // Keep refs in sync
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { selectedListIdRef.current = selectedListId; }, [selectedListId]);

  // Load lists
  const loadLists = useCallback(async (autoSelect?: string) => {
    try {
      const res = await fetch('/api/voice/lists');
      if (res.ok) {
        const data = await res.json();
        setLists(data);
        if (autoSelect) {
          setSelectedListId(autoSelect);
        } else if (data.length > 0 && !selectedListId) {
          setSelectedListId(data[0].id);
        }
      }
    } catch { /* */ }
    finally { setLoading(false); }
  }, [selectedListId]);

  useEffect(() => { loadLists(); }, []);

  // Import list handler
  async function handleImport() {
    if (!importName || !importCsv) return;
    setImporting(true);
    try {
      const res = await fetch('/api/voice/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: importName, csvText: importCsv }),
      });
      if (res.ok) {
        const newList = await res.json();
        setShowImport(false);
        setImportName('');
        setImportCsv('');
        if (importFileRef.current) importFileRef.current.value = '';
        await loadLists(newList.id);
      }
    } catch { /* */ }
    finally { setImporting(false); }
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => setImportCsv(evt.target?.result as string);
    reader.readAsText(file);
  }

  // Manual dial handler
  async function handleManualDial() {
    if (!manualPhone) return;

    const ready = await initTwilioDevice();
    if (!ready) return;

    setSessionStatus('active');
    sessionActiveRef.current = true;
    setStats({ attempts: 1, connected: 0, connectRate: 0, voicemail: 0, noAnswer: 0, errors: 0, talkSeconds: 0, queueRemaining: 0 });
    setEvents([]);
    setCurrentCall(null);
    addEvent(`Manual dial: ${manualName || manualPhone}`);

    try {
      const res = await fetch('/api/voice/twilio/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'manual', phone: manualPhone, name: manualName || undefined }),
      });
      const data = await res.json();

      if (data.error) {
        addEvent(`Error: ${data.error}`, 'skip');
        stopSession();
        return;
      }

      const sid = data.sessionId;
      setSessionId(sid);
      sessionIdRef.current = sid;
      await connectAgentToConference(sid);

      setCurrentCall({
        callSid: data.callSid,
        dbCallId: data.callRecord?.id || null,
        contactId: 'manual',
        phone: manualPhone,
        name: manualName || null,
        phase: 'dialing',
        talkSeconds: 0,
        startedAt: null,
      });

      setShowManualDial(false);
      startStatusPolling(data.callSid, data.callRecord?.id, { id: 'manual', phone: manualPhone, name: manualName || null }, sid, '');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      addEvent(`Dial failed: ${msg}`, 'skip');
      stopSession();
    }
  }

  // Talk time ticker
  useEffect(() => {
    if (sessionStatus === 'active') {
      tickRef.current = setInterval(() => {
        setCurrentCall(prev => {
          if (prev && prev.phase === 'connected' && prev.startedAt) {
            return { ...prev, talkSeconds: Math.floor((Date.now() - prev.startedAt) / 1000) };
          }
          return prev;
        });
      }, 1000);
    } else {
      if (tickRef.current) clearInterval(tickRef.current);
    }
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [sessionStatus]);

  // Initialize Twilio Device
  async function initTwilioDevice(): Promise<boolean> {
    try {
      // Dynamic import of Twilio Voice SDK (browser-only)
      const { Device } = await import('@twilio/voice-sdk');

      // Get access token
      const tokenRes = await fetch('/api/voice/twilio/token');
      if (!tokenRes.ok) throw new Error('Failed to get Twilio token');
      const { token } = await tokenRes.json();

      const device = new Device(token, {
        edge: 'ashburn',
        closeProtection: true,
      });

      device.on('error', (err: Error) => {
        addEvent(`Device error: ${err.message}`, 'skip');
      });

      await device.register();
      deviceRef.current = device;
      setMicPermission('granted');
      addEvent('Microphone connected — ready to dial');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize audio';
      addEvent(`Audio setup failed: ${msg}`, 'skip');
      setMicPermission('denied');
      return false;
    }
  }

  // Disconnect agent from current conference (before transitioning to next call)
  function disconnectAgent() {
    try {
      const conn = connectionRef.current as { disconnect?: () => void } | null;
      if (conn && typeof conn.disconnect === 'function') conn.disconnect();
    } catch { /* */ }
    connectionRef.current = null;
  }

  // Connect agent to conference
  async function connectAgentToConference(sid: string): Promise<void> {
    try {
      const { Device } = await import('@twilio/voice-sdk');
      const device = deviceRef.current as InstanceType<typeof Device>;
      if (!device) return;

      const call = await device.connect({
        params: {
          type: 'agent',
          sessionId: sid,
        },
      });

      connectionRef.current = call;

      call.on('disconnect', () => {
        connectionRef.current = null;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to conference';
      addEvent(`Conference connect failed: ${msg}`, 'skip');
    }
  }

  // Dial next contact
  async function dialNext(sid: string, listId: string, isFirst: boolean = false) {
    if (!sessionActiveRef.current) return;

    // Disconnect agent from previous conference before dialing next
    if (!isFirst) disconnectAgent();

    const action = isFirst ? 'start' : 'next';
    const payload = isFirst
      ? { action, listId }
      : { action, listId, sessionId: sid };

    try {
      const res = await fetch('/api/voice/twilio/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.done) {
        addEvent('All contacts dialed — session complete', 'end');
        stopSession();
        return;
      }

      if (data.error) {
        addEvent(`Error: ${data.error}`, 'skip');
        if (isFirst) {
          addEvent('Could not start — check Twilio config', 'end');
          stopSession();
          return;
        }
        setTimeout(() => {
          if (sessionActiveRef.current) dialNext(sid, listId);
        }, 2000);
        return;
      }

      const newSessionId = data.sessionId || sid;
      if (isFirst) {
        setSessionId(newSessionId);
        sessionIdRef.current = newSessionId;
      }
      // (Re)connect agent to conference for every call
      await connectAgentToConference(newSessionId);

      setCurrentCall({
        callSid: data.callSid,
        dbCallId: data.callRecord?.id || null,
        contactId: data.contact.id,
        phone: data.contact.phone,
        name: data.contact.name,
        phase: 'dialing',
        talkSeconds: 0,
        startedAt: null,
      });

      setStats(prev => ({
        ...prev,
        attempts: prev.attempts + 1,
        queueRemaining: Math.max(0, prev.queueRemaining - 1),
      }));

      addEvent(`Dialing ${data.contact.name || data.contact.phone}...`);

      // Start polling for call status
      startStatusPolling(data.callSid, data.callRecord?.id, data.contact, newSessionId, listId);

    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      addEvent(`Dial failed: ${msg}`, 'skip');
      if (isFirst) {
        addEvent('Could not start — check Twilio config', 'end');
        stopSession();
        return;
      }
      setTimeout(() => {
        if (sessionActiveRef.current) dialNext(sid, listId);
      }, 3000);
    }
  }

  // Poll for call status changes
  function startStatusPolling(
    callSid: string,
    dbCallId: string | null,
    contact: { id: string; phone: string; name: string | null },
    sid: string,
    listId: string
  ) {
    if (pollRef.current) clearInterval(pollRef.current);

    let lastStatus = 'queued';

    pollRef.current = setInterval(async () => {
      try {
        // Check the call status from our DB
        const res = await fetch(`/api/voice/call?list=true`);
        if (!res.ok) return;

        const calls = await res.json();
        const call = calls.find((c: { vapi_call_id: string }) => c.vapi_call_id === callSid);
        if (!call) return;

        const status = call.status;

        if (status !== lastStatus) {
          lastStatus = status;

          if (status === 'ringing') {
            setCurrentCall(prev => prev ? { ...prev, phase: 'ringing' } : prev);
            addEvent(`Ringing ${contact.name || contact.phone}...`);
          }

          if (status === 'in-progress') {
            setCurrentCall(prev => prev ? {
              ...prev,
              phase: 'connected',
              startedAt: Date.now(),
            } : prev);
            setStats(prev => ({
              ...prev,
              connected: prev.connected + 1,
              connectRate: Math.round(((prev.connected + 1) / Math.max(1, prev.attempts)) * 100),
            }));
            addEvent(`Connected to ${contact.name || contact.phone}`, 'connect');
          }

          if (status === 'ended') {
            if (pollRef.current) clearInterval(pollRef.current);

            const outcome = call.outcome;

            if (outcome === 'voicemail') {
              setStats(prev => ({ ...prev, voicemail: prev.voicemail + 1 }));
              addEvent(`${contact.name || contact.phone} — Voicemail (skipped)`, 'vm');
              setCurrentCall(null);
              if (listId) {
                setTimeout(() => {
                  if (sessionActiveRef.current) dialNext(sid, listId);
                }, 1500);
              } else {
                addEvent('Session ended');
                stopSession();
              }
            } else if (outcome === 'no_answer') {
              setStats(prev => ({ ...prev, noAnswer: prev.noAnswer + 1 }));
              addEvent(`${contact.name || contact.phone} — No answer`, 'cancel');
              setCurrentCall(null);
              if (listId) {
                setTimeout(() => {
                  if (sessionActiveRef.current) dialNext(sid, listId);
                }, 1500);
              } else {
                addEvent('Session ended');
                stopSession();
              }
            } else if (outcome === 'error') {
              setStats(prev => ({ ...prev, errors: prev.errors + 1 }));
              addEvent(`${contact.name || contact.phone} — Failed`, 'skip');
              setCurrentCall(null);
              if (listId) {
                setTimeout(() => {
                  if (sessionActiveRef.current) dialNext(sid, listId);
                }, 2000);
              } else {
                addEvent('Session ended');
                stopSession();
              }
            } else {
              // Call completed (was connected, then ended) — go to wrap-up
              setCurrentCall(prev => {
                if (prev) {
                  setStats(s => ({ ...s, talkSeconds: s.talkSeconds + prev.talkSeconds }));
                  addEvent(`Call ended with ${contact.name || contact.phone} (${formatClock(prev.talkSeconds)})`, 'end');
                  return { ...prev, phase: 'wrap_up' };
                }
                return prev;
              });
            }
          }
        }
      } catch { /* polling error — ignore */ }
    }, 2000);

    // Safety: stop polling after 5 minutes
    setTimeout(() => { if (pollRef.current) clearInterval(pollRef.current); }, 300000);
  }

  // Count pending contacts
  async function countQueue(listId: string): Promise<number> {
    try {
      const res = await fetch(`/api/voice/lists?contacts=${listId}`);
      if (!res.ok) return 0;
      const data = await res.json();
      return data.filter((c: { status: string }) => c.status === 'pending').length;
    } catch { return 0; }
  }

  // Session controls
  async function startSession() {
    if (!selectedListId) return;

    const queueCount = await countQueue(selectedListId);
    if (queueCount === 0) {
      addEvent('No pending contacts in this list', 'skip');
      return;
    }

    // Initialize Twilio device
    const ready = await initTwilioDevice();
    if (!ready) return;

    setSessionStatus('active');
    sessionActiveRef.current = true;
    setStats({ attempts: 0, connected: 0, connectRate: 0, voicemail: 0, noAnswer: 0, errors: 0, talkSeconds: 0, queueRemaining: queueCount });
    setEvents([]);
    setSelectedDispo(null);
    setCallNotes('');
    setCurrentCall(null);

    addEvent('Session started — Power dialing (1 line)');

    // Start dialing
    dialNext('', selectedListId, true);
  }

  function pauseSession() {
    setSessionStatus('paused');
    sessionActiveRef.current = false;
    if (pollRef.current) clearInterval(pollRef.current);
    addEvent('Session paused');
  }

  function resumeSession() {
    setSessionStatus('active');
    sessionActiveRef.current = true;
    addEvent('Session resumed');

    // If no active call, dial next
    if (!currentCall || currentCall.phase === 'idle') {
      const sid = sessionIdRef.current || '';
      dialNext(sid, selectedListIdRef.current);
    }
  }

  function stopSession() {
    setSessionStatus('idle');
    sessionActiveRef.current = false;
    if (pollRef.current) clearInterval(pollRef.current);

    // End current call if any
    if (currentCall && currentCall.callSid) {
      fetch('/api/voice/twilio/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop', sessionId: sessionIdRef.current, callSid: currentCall.callSid }),
      }).catch(() => {});
    }

    // Disconnect agent from conference
    try {
      const conn = connectionRef.current as { disconnect?: () => void } | null;
      if (conn && typeof conn.disconnect === 'function') conn.disconnect();
    } catch { /* */ }

    // Destroy device
    try {
      const dev = deviceRef.current as { destroy?: () => void } | null;
      if (dev && typeof dev.destroy === 'function') dev.destroy();
    } catch { /* */ }

    deviceRef.current = null;
    connectionRef.current = null;
    setCurrentCall(null);
    setSessionId(null);
    addEvent('Session ended', 'end');
  }

  // Hang up current lead
  async function hangupLead() {
    if (!currentCall) return;

    try {
      await fetch('/api/voice/twilio/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hangup', callSid: currentCall.callSid, sessionId: sessionIdRef.current }),
      });
    } catch { /* */ }

    if (pollRef.current) clearInterval(pollRef.current);
    setStats(prev => ({ ...prev, talkSeconds: prev.talkSeconds + (currentCall.talkSeconds || 0) }));
    addEvent(`Call ended with ${currentCall.name || currentCall.phone} (${formatClock(currentCall.talkSeconds)})`, 'end');
    setCurrentCall(prev => prev ? { ...prev, phase: 'wrap_up' } : prev);
  }

  // Submit disposition
  async function submitDisposition() {
    if (!selectedDispo || !currentCall) return;

    const dispoLabel = DISPOSITIONS.find(d => d.id === selectedDispo)?.label || selectedDispo;

    try {
      await fetch('/api/voice/twilio/dial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'disposition',
          callId: currentCall.dbCallId,
          contactId: currentCall.contactId,
          outcome: selectedDispo,
          notes: callNotes || undefined,
        }),
      });
    } catch { /* */ }

    addEvent(`Outcome: ${dispoLabel} — ${currentCall.name || currentCall.phone}`, 'info');
    setSelectedDispo(null);
    setCallNotes('');
    setCurrentCall(null);

    // Disconnect agent then auto-dial next
    if (sessionActiveRef.current) {
      disconnectAgent();
      setTimeout(() => {
        dialNext(sessionIdRef.current || '', selectedListIdRef.current);
      }, 1000);
    }
  }

  function skipDisposition() {
    if (!currentCall) return;
    setSelectedDispo(null);
    setCallNotes('');
    setCurrentCall(null);

    if (sessionActiveRef.current) {
      disconnectAgent();
      setTimeout(() => {
        dialNext(sessionIdRef.current || '', selectedListIdRef.current);
      }, 500);
    }
  }

  // Computed
  const selectedList = lists.find(l => l.id === selectedListId);
  const isLive = sessionStatus === 'active';
  const isPaused = sessionStatus === 'paused';
  const isIdle = sessionStatus === 'idle';
  const isConnected = currentCall?.phase === 'connected';
  const isWrapUp = currentCall?.phase === 'wrap_up';
  const isDialing = currentCall?.phase === 'dialing' || currentCall?.phase === 'ringing';

  if (loading) return <div className="text-muted-foreground p-4">Loading...</div>;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Praxis Dialer</h1>
          <p className="text-muted-foreground mt-1">Power dialing with live browser audio — one lead at a time.</p>
        </div>
        <div className="flex items-center gap-2">
          {isIdle && (
            <Button variant="outline" onClick={() => setShowManualDial(!showManualDial)}>
              Dial number
            </Button>
          )}
          {micPermission === 'granted' && (
            <Badge variant="success">Mic connected</Badge>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-card rounded-xl border border-border p-5 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          {/* List selector */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Calling list</label>
            <div className="flex gap-2">
              <select
                value={selectedListId}
                onChange={(e) => setSelectedListId(e.target.value)}
                disabled={!isIdle}
                className="flex-1 border border-border rounded-lg px-3 py-2 bg-background text-sm disabled:opacity-50"
              >
                <option value="">Choose a list...</option>
                {lists.map(l => (
                  <option key={l.id} value={l.id}>{l.name} ({l.total_contacts} contacts)</option>
                ))}
              </select>
              {isIdle && (
                <button
                  onClick={() => setShowImport(!showImport)}
                  className="px-3 py-2 border border-border rounded-lg bg-background text-sm hover:bg-muted/50 transition-colors whitespace-nowrap"
                >
                  + Import
                </button>
              )}
            </div>
          </div>

          {/* Mode (fixed to power) */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Mode</label>
            <div className="border border-border rounded-lg px-3 py-2 bg-background text-sm text-muted-foreground">
              Power dialing — 1 line
            </div>
          </div>

          {/* Outbound number */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Outbound number</label>
            <div className="border border-border rounded-lg px-3 py-2 bg-background text-sm text-muted-foreground">
              Twilio — {selectedList?.phone_number_id ? selectedList.phone_number_id.slice(0, 12) + '...' : 'Default'}
            </div>
          </div>

          {/* Status + Controls */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">&nbsp;</label>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-2 h-9 px-3 rounded-full border text-sm font-medium whitespace-nowrap ${
                isConnected ? 'border-green-500/40 bg-green-500/5 text-green-400'
                : isDialing ? 'border-blue-500/40 bg-blue-500/5 text-blue-400'
                : isLive ? 'border-green-500/40 bg-green-500/5 text-green-400'
                : isPaused ? 'border-amber-500/40 bg-amber-500/5 text-amber-400'
                : 'border-border bg-card text-muted-foreground'
              }`}>
                <span className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-green-500 animate-pulse'
                  : isDialing ? 'bg-blue-500 animate-pulse'
                  : isLive ? 'bg-green-500 animate-pulse'
                  : isPaused ? 'bg-amber-500'
                  : 'bg-muted-foreground/40'
                }`} />
                {isConnected ? 'On call' : isDialing ? 'Dialing' : isLive ? 'Waiting' : isPaused ? 'Paused' : 'Ready'}
              </span>

              {isIdle && (
                <Button onClick={startSession} disabled={!selectedListId}>Start calling</Button>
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

        {/* Metrics */}
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-0 border-t border-border mt-4 -mx-5 -mb-5">
          {[
            { label: 'Attempts', value: stats.attempts },
            { label: 'Connected', value: stats.connected },
            { label: 'Connect rate', value: stats.attempts > 0 ? `${stats.connectRate}%` : '—' },
            { label: 'Voicemail', value: stats.voicemail },
            { label: 'No answer', value: stats.noAnswer },
            { label: 'Errors', value: stats.errors },
            { label: 'Talk time', value: formatClock(stats.talkSeconds + (currentCall?.phase === 'connected' ? currentCall.talkSeconds : 0)) },
            { label: 'Queue', value: stats.queueRemaining },
          ].map((m, i) => (
            <div key={i} className="px-4 py-3 border-r border-border last:border-r-0">
              <span className="block text-xs text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">{m.label}</span>
              <span className="block text-xl font-light tabular-nums tracking-tight leading-7">{m.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Import List Form */}
      {showImport && isIdle && (
        <div className="bg-card rounded-xl border border-border p-5 mb-4 max-w-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Import calling list</h3>
            <button onClick={() => setShowImport(false)} className="text-muted-foreground hover:text-foreground text-lg leading-none">&times;</button>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">List name</label>
            <input
              type="text"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm"
              placeholder="e.g. December Leads"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Upload CSV</label>
            <input
              ref={importFileRef}
              type="file"
              accept=".csv"
              onChange={handleImportFile}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-sm file:bg-primary/20 file:text-primary cursor-pointer"
            />
            <p className="text-xs text-muted-foreground mt-1">CSV with columns: phone, name</p>
          </div>
          {importCsv && (
            <p className="text-xs text-green-400">File loaded ({importCsv.split('\n').length - 1} rows)</p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setShowImport(false); setImportName(''); setImportCsv(''); }}>Cancel</Button>
            <Button onClick={handleImport} disabled={importing || !importName || !importCsv}>
              {importing ? 'Importing...' : 'Import & select'}
            </Button>
          </div>
        </div>
      )}

      {/* Manual Dial Form */}
      {showManualDial && isIdle && (
        <div className="bg-card rounded-xl border border-border p-5 mb-4 max-w-md space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Dial a number</h3>
            <button onClick={() => setShowManualDial(false)} className="text-muted-foreground hover:text-foreground text-lg leading-none">&times;</button>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Phone number</label>
            <input
              type="tel"
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm"
              placeholder="+12125551234"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Name (optional)</label>
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              className="w-full border border-border rounded-lg px-3 py-2 bg-background text-sm"
              placeholder="John Smith"
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setShowManualDial(false); setManualPhone(''); setManualName(''); }}>Cancel</Button>
            <Button onClick={handleManualDial} disabled={!manualPhone}>Call now</Button>
          </div>
        </div>
      )}

      {/* Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[5fr_6fr] gap-4 items-start">

        {/* Left: Current Call Status + Queue Info */}
        <div className="flex flex-col gap-4">
          {/* Line Status */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                Line 1
              </h3>
              <Badge variant={
                isConnected ? 'success'
                : isDialing ? 'primary'
                : isWrapUp ? 'warning'
                : 'muted'
              }>
                {isConnected ? 'Connected' : isDialing ? (currentCall?.phase === 'ringing' ? 'Ringing' : 'Dialing') : isWrapUp ? 'Wrap Up' : 'Available'}
              </Badge>
            </div>
            <div className="p-5">
              {currentCall ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center text-base font-semibold">
                      {(currentCall.name || '?')[0].toUpperCase()}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{currentCall.name || 'Unknown'}</div>
                      <div className="text-sm text-muted-foreground font-mono">{currentCall.phone}</div>
                    </div>
                    {isConnected && (
                      <span className="text-xl font-light tabular-nums text-green-400">{formatClock(currentCall.talkSeconds)}</span>
                    )}
                  </div>
                  {isDialing && (
                    <div className="h-1 rounded-full bg-border overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full animate-pulse" style={{ width: currentCall.phase === 'ringing' ? '60%' : '30%' }} />
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {isLive ? 'Waiting to dial next contact...' : isPaused ? 'Paused' : 'Start a session to begin dialing'}
                </p>
              )}
            </div>
          </div>

          {/* Session Log */}
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                Session log
              </h3>
              <span className="text-xs text-muted-foreground">{stats.queueRemaining} remaining</span>
            </div>
            <div className="max-h-64 overflow-y-auto px-5 py-3">
              {events.length > 0 ? (
                <div className="space-y-1">
                  {events.map((e, i) => (
                    <div key={i} className={`flex gap-2 text-xs items-baseline ${
                      e.kind === 'connect' ? 'text-green-400'
                      : e.kind === 'cancel' ? 'text-amber-400'
                      : e.kind === 'vm' ? 'text-indigo-400'
                      : e.kind === 'skip' ? 'text-red-400'
                      : e.kind === 'end' ? 'text-muted-foreground'
                      : 'text-muted-foreground'
                    }`}>
                      <time className="text-muted-foreground/60 tabular-nums flex-none w-16 whitespace-nowrap">{e.time}</time>
                      <span>{e.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Start a session and each call result appears here.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Conversation Panel */}
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          {isConnected && currentCall ? (
            <>
              {/* Connected call header */}
              <div className="flex items-center gap-4 px-5 py-4 border-b border-border">
                <span className="w-11 h-11 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center text-base font-semibold">
                  {(currentCall.name || '?')[0].toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{currentCall.name || 'Unknown Contact'}</div>
                  <div className="text-sm text-muted-foreground">{currentCall.phone}</div>
                </div>
                <div className="text-right flex-none">
                  <div className="text-2xl font-light tabular-nums tracking-tight text-green-400">
                    {formatClock(currentCall.talkSeconds)}
                  </div>
                  <span className="text-xs text-green-400">Live call</span>
                </div>
                <Button variant="destructive" onClick={hangupLead}>End call</Button>
              </div>

              {/* Talk track */}
              <div className="px-5 py-4">
                <div className="border border-blue-500/30 bg-blue-500/5 rounded-xl p-4 text-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium flex items-center gap-1.5">
                      <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>
                      Talk track
                    </span>
                  </div>
                  <p className="text-muted-foreground">Hi, this is calling from Allstate Fund Pros. We help business owners access working capital quickly. Do you have a moment to chat about funding options?</p>
                  <ol className="list-decimal list-inside mt-2 space-y-1 text-muted-foreground">
                    <li>How much funding are you looking for?</li>
                    <li>What would you use the funds for?</li>
                    <li>How long have you been in business?</li>
                    <li>What is your monthly revenue?</li>
                  </ol>
                </div>
              </div>
            </>
          ) : isWrapUp && currentCall ? (
            <>
              {/* Wrap-up header */}
              <div className="flex items-center gap-4 px-5 py-4 border-b border-border">
                <span className="w-11 h-11 rounded-full bg-primary/20 text-primary flex items-center justify-center text-base font-semibold">
                  {(currentCall.name || '?')[0].toUpperCase()}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{currentCall.name || 'Unknown Contact'}</div>
                  <div className="text-sm text-muted-foreground">{currentCall.phone}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg tabular-nums">{formatClock(currentCall.talkSeconds)}</div>
                  <span className="text-xs text-muted-foreground">Call ended</span>
                </div>
              </div>

              {/* Disposition form */}
              <div className="px-5 py-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Call outcome</span>
                    <span className="text-xs text-muted-foreground">Select before next call</span>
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

                <div className="flex gap-2">
                  <Button onClick={submitDisposition} disabled={!selectedDispo}>
                    Save &amp; dial next
                  </Button>
                  <Button variant="outline" onClick={skipDisposition}>
                    Skip
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="px-5 py-16 text-center">
              <svg className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <h4 className="font-medium mb-1">
                {isDialing ? 'Dialing...' : isLive ? 'Waiting for next call' : isPaused ? 'Paused' : 'No call in progress'}
              </h4>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                {isIdle
                  ? 'Choose a list and press Start calling. Your browser mic and speakers become your phone — when someone picks up you talk to them here.'
                  : isDialing
                  ? 'The system is dialing the next contact. If they pick up you will be connected automatically.'
                  : 'Waiting for the next contact to be dialed.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
