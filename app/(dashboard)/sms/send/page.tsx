'use client';

import { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';

interface SentMessage {
  id: string;
  to: string;
  body: string;
  status: string;
  createdAt: string;
}

export default function ManualSendPage() {
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [fromNumber, setFromNumber] = useState('');
  const [sendilloNumbers, setSendilloNumbers] = useState<{ number: string; status: string }[]>([]);
  const [loadingNumbers, setLoadingNumbers] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [recentMessages, setRecentMessages] = useState<SentMessage[]>([]);

  useEffect(() => {
    fetch('/api/sms/numbers')
      .then(r => r.json())
      .then(data => {
        setSendilloNumbers(data.numbers || []);
        const active = (data.numbers || []).find((n: { status: string }) => n.status === 'Active');
        if (active) setFromNumber(active.number);
      })
      .catch(() => {})
      .finally(() => setLoadingNumbers(false));
  }, []);

  useEffect(() => {
    fetch('/api/sms/send?recent=true')
      .then(r => r.json())
      .then(data => setRecentMessages(data.messages || []))
      .catch(() => {});
  }, []);

  const handleSend = async () => {
    if (!to.trim() || !message.trim() || !fromNumber) return;
    setSending(true);
    setResult(null);
    try {
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manual: true,
          to: to.trim(),
          body: message.trim(),
          fromNumber,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult({ success: true, message: `SMS sent! Message ID: ${data.messageId || 'N/A'}` });
        setRecentMessages(prev => [{
          id: data.messageId?.toString() || Date.now().toString(),
          to: to.trim(),
          body: message.trim(),
          status: 'sent',
          createdAt: new Date().toISOString(),
        }, ...prev]);
        setMessage('');
      } else {
        setResult({ success: false, message: data.error || 'Failed to send' });
      }
    } catch (e) {
      setResult({ success: false, message: e instanceof Error ? e.message : 'Failed to send' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Send SMS</h1>
        <p className="text-muted-foreground mt-1">Send a manual SMS to any phone number worldwide</p>
      </div>

      <div className="bg-card rounded-xl border border-border p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">To Phone Number</label>
          <input
            type="text"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="+1234567890 or +923001234567"
            className="w-full border border-border rounded-lg px-4 py-2.5 bg-background"
          />
          <p className="text-xs text-muted-foreground mt-1">Include country code (e.g. +1 for US, +44 for UK, +92 for Pakistan)</p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">From Number</label>
          {loadingNumbers ? (
            <div className="w-full border border-border rounded-lg px-4 py-2.5 bg-background text-muted-foreground text-sm">Loading numbers...</div>
          ) : sendilloNumbers.length > 0 ? (
            <select
              value={fromNumber}
              onChange={(e) => setFromNumber(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2.5 bg-background"
            >
              <option value="">Select number...</option>
              {sendilloNumbers.map((n) => (
                <option key={n.number} value={n.number}>{n.number} ({n.status})</option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={fromNumber}
              onChange={(e) => setFromNumber(e.target.value)}
              placeholder="+1XXXXXXXXXX"
              className="w-full border border-border rounded-lg px-4 py-2.5 bg-background"
            />
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Message</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your message..."
            rows={4}
            className="w-full border border-border rounded-lg px-4 py-2.5 bg-background resize-none"
          />
          <p className="text-xs text-muted-foreground mt-1">{message.length} characters</p>
        </div>

        {result && (
          <div className={`p-3 rounded-lg text-sm ${result.success ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
            {result.message}
          </div>
        )}

        <Button onClick={handleSend} disabled={sending || !to.trim() || !message.trim() || !fromNumber}>
          {sending ? 'Sending...' : 'Send SMS'}
        </Button>
      </div>

      {recentMessages.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold mb-4">Recent Sent Messages</h2>
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">To</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Message</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Sent</th>
                </tr>
              </thead>
              <tbody>
                {recentMessages.slice(0, 10).map((m) => (
                  <tr key={m.id} className="border-b border-border hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono text-sm">{m.to}</td>
                    <td className="px-4 py-3 text-sm max-w-xs truncate">{m.body}</td>
                    <td className="px-4 py-3">
                      <Badge variant={m.status === 'delivered' ? 'success' : m.status === 'sent' ? 'primary' : 'muted'}>{m.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{new Date(m.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
