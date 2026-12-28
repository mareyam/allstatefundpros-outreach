'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';

interface CampaignContact {
  id: string;
  phone: string;
  first_name: string | null;
  last_name: string | null;
  extra_data: Record<string, string> | null;
  morning_sent: boolean;
  morning_status: string;
  evening_sent: boolean;
  evening_status: string;
  reply_status: string;
  created_at: string;
  campaign_id: string;
  sms_campaigns: { name: string; csv_filename?: string; status: string };
}

interface Conversation {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  campaignName: string;
  lastMessage: string;
  lastDate: string;
  hasReply: boolean;
  replyClassification: string | null;
}

interface ThreadMessage {
  id: string;
  type: 'outbound' | 'inbound';
  body: string;
  status: string;
  sendType: string | null;
  createdAt: string;
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  totalPages: number;
}

type Tab = 'campaign' | 'conversations' | 'qualified';

export default function ContactsPage() {
  const [tab, setTab] = useState<Tab>('campaign');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Campaign contacts
  const [contacts, setContacts] = useState<CampaignContact[]>([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Conversations
  const [convos, setConvos] = useState<Conversation[]>([]);
  const [convoTotal, setConvoTotal] = useState(0);
  const [convoPages, setConvoPages] = useState(1);
  const [convoPage, setConvoPage] = useState(1);
  const [selectedConvo, setSelectedConvo] = useState<Conversation | null>(null);
  const [thread, setThread] = useState<ThreadMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  // Cleanup
  const [cleanupCount, setCleanupCount] = useState<number | null>(null);

  // Load contacts / qualified
  useEffect(() => {
    if (tab === 'conversations') return;
    setLoading(true);
    const tabParam = tab === 'campaign' ? 'campaign' : 'qualified';
    fetch(`/api/contacts?tab=${tabParam}&page=${page}&search=${encodeURIComponent(search)}`)
      .then(r => r.json())
      .then(res => {
        setContacts(res.data || []);
        setTotalContacts(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tab, page, search]);

  // Load conversations
  useEffect(() => {
    if (tab !== 'conversations') return;
    setLoading(true);
    fetch(`/api/contacts/conversations?page=${convoPage}`)
      .then(r => r.json())
      .then(res => {
        setConvos(res.data || []);
        setConvoTotal(res.total || 0);
        setConvoPages(res.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tab, convoPage]);

  // Load thread for selected conversation
  const loadThread = useCallback((convo: Conversation) => {
    setSelectedConvo(convo);
    setThreadLoading(true);
    fetch(`/api/contacts/conversations?phone=${encodeURIComponent(convo.phone)}`)
      .then(r => r.json())
      .then(res => setThread(res.thread || []))
      .catch(() => {})
      .finally(() => setThreadLoading(false));
  }, []);

  // Send manual message
  const handleSend = async () => {
    if (!selectedConvo || !newMessage.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/contacts/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: selectedConvo.phone, message: newMessage }),
      });
      if (res.ok) {
        setNewMessage('');
        loadThread(selectedConvo);
      }
    } catch { /* */ }
    finally { setSending(false); }
  };

  // Check cleanup eligibility
  useEffect(() => {
    fetch('/api/contacts/cleanup')
      .then(r => r.json())
      .then(res => setCleanupCount(res.eligible || 0))
      .catch(() => {});
  }, []);

  const smsStatusBadge = (sent: boolean, status: string) => {
    if (!sent) return <Badge variant="muted">Pending</Badge>;
    if (status === 'delivered') return <Badge variant="success">Delivered</Badge>;
    if (status === 'failed') return <Badge variant="destructive">Failed</Badge>;
    if (status === 'sent') return <Badge variant="primary">Sent</Badge>;
    return <Badge variant="muted">{status}</Badge>;
  };

  const replyBadge = (status: string) => {
    if (status === 'interested') return <Badge variant="success">YES</Badge>;
    if (status === 'stop') return <Badge variant="destructive">STOP</Badge>;
    if (status === 'other') return <Badge variant="warning">Other</Badge>;
    return <Badge variant="muted">None</Badge>;
  };

  const Pagination = ({ currentPage, total, pages, onPageChange }: { currentPage: number; total: number; pages: number; onPageChange: (p: number) => void }) => (
    <div className="flex items-center justify-between mt-4 px-2">
      <p className="text-sm text-muted-foreground">
        Showing {Math.min((currentPage - 1) * 25 + 1, total)}–{Math.min(currentPage * 25, total)} of {total}
      </p>
      <div className="flex gap-2">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="px-3 py-1.5 text-sm rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <span className="px-3 py-1.5 text-sm text-muted-foreground">
          Page {currentPage} of {pages}
        </span>
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= pages}
          className="px-3 py-1.5 text-sm rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Contacts</h1>
          <p className="text-muted-foreground mt-1">All contacts uploaded via CSV campaigns</p>
        </div>
        <div className="flex gap-2">
          {cleanupCount !== null && cleanupCount > 0 && (
            <Badge variant="warning">{cleanupCount} ready for cleanup</Badge>
          )}
          <Link href="/contacts/suppressions">
            <Button variant="outline" size="sm">Suppression List</Button>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {(['campaign', 'conversations', 'qualified'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => { setTab(t); setPage(1); setConvoPage(1); setSelectedConvo(null); }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t ? 'bg-primary text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {t === 'campaign' ? 'Campaign Contacts' : t === 'conversations' ? 'Conversations' : 'Qualified (Replied YES)'}
          </button>
        ))}
      </div>

      {/* Campaign Contacts Tab */}
      {tab === 'campaign' && (
        <>
          <div className="mb-4">
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by phone or name..."
              className="w-full max-w-sm border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Phone</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Name</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Company</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Campaign</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">File</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Morning</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Evening</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Reply</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">Loading...</td></tr>
                  ) : contacts.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">No campaign contacts yet.</td></tr>
                  ) : (
                    contacts.map((c) => (
                      <tr key={c.id} className="border-b border-border hover:bg-muted/30">
                        <td className="px-4 py-3 font-mono text-sm">{c.phone}</td>
                        <td className="px-4 py-3 text-sm">{[c.first_name, c.last_name].filter(Boolean).join(' ') || '—'}</td>
                        <td className="px-4 py-3 text-sm">{c.extra_data?.Company || c.extra_data?.company || '—'}</td>
                        <td className="px-4 py-3 text-sm font-medium">{c.sms_campaigns?.name || '—'}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{c.sms_campaigns?.csv_filename || '—'}</td>
                        <td className="px-4 py-3">{smsStatusBadge(c.morning_sent, c.morning_status)}</td>
                        <td className="px-4 py-3">{smsStatusBadge(c.evening_sent, c.evening_status)}</td>
                        <td className="px-4 py-3">{replyBadge(c.reply_status)}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {totalContacts > 0 && (
            <Pagination currentPage={page} total={totalContacts} pages={totalPages} onPageChange={setPage} />
          )}
        </>
      )}

      {/* Conversations Tab — GoHighLevel style */}
      {tab === 'conversations' && (
        <div className="bg-card rounded-xl border border-border overflow-hidden flex" style={{ height: 'calc(100vh - 240px)', minHeight: '500px' }}>
          {/* Left: Conversation List */}
          <div className="w-80 border-r border-border flex flex-col shrink-0">
            <div className="p-3 border-b border-border">
              <input type="text" placeholder="Search conversations..."
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background" />
            </div>
            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <div className="p-4 text-center text-muted-foreground text-sm">Loading...</div>
              ) : convos.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground text-sm">No conversations yet. Send SMS from a campaign first.</div>
              ) : (
                convos.map(c => (
                  <button
                    key={c.id}
                    onClick={() => loadThread(c)}
                    className={`w-full text-left p-3 border-b border-border hover:bg-muted/50 transition-colors ${
                      selectedConvo?.id === c.id ? 'bg-primary/10 border-l-2 border-l-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-sm truncate">
                        {[c.firstName, c.lastName].filter(Boolean).join(' ') || c.phone}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0 ml-2">
                        {new Date(c.lastDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground truncate pr-2">{c.lastMessage || 'No messages'}</p>
                      {c.hasReply && (
                        <Badge variant={c.replyClassification === 'interested' ? 'success' : c.replyClassification === 'stop' ? 'destructive' : 'muted'} >
                          {c.replyClassification === 'interested' ? 'YES' : c.replyClassification === 'stop' ? 'STOP' : 'Reply'}
                        </Badge>
                      )}
                    </div>
                    {c.company && <p className="text-xs text-muted-foreground mt-0.5">{c.company}</p>}
                  </button>
                ))
              )}
            </div>
            {convoTotal > 25 && (
              <div className="p-2 border-t border-border flex items-center justify-between">
                <button onClick={() => setConvoPage(p => Math.max(1, p - 1))} disabled={convoPage <= 1}
                  className="px-2 py-1 text-xs rounded border border-border hover:bg-muted disabled:opacity-40">Prev</button>
                <span className="text-xs text-muted-foreground">{convoPage}/{convoPages}</span>
                <button onClick={() => setConvoPage(p => Math.min(convoPages, p + 1))} disabled={convoPage >= convoPages}
                  className="px-2 py-1 text-xs rounded border border-border hover:bg-muted disabled:opacity-40">Next</button>
              </div>
            )}
          </div>

          {/* Right: Thread View */}
          <div className="flex-1 flex flex-col">
            {!selectedConvo ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground">
                <div className="text-center">
                  <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <p className="text-sm">Select a conversation to view messages</p>
                </div>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="p-4 border-b border-border flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">
                      {[selectedConvo.firstName, selectedConvo.lastName].filter(Boolean).join(' ') || selectedConvo.phone}
                    </h3>
                    <p className="text-xs text-muted-foreground">{selectedConvo.phone} · {selectedConvo.campaignName}</p>
                  </div>
                  {selectedConvo.hasReply && (
                    <Badge variant={selectedConvo.replyClassification === 'interested' ? 'success' : selectedConvo.replyClassification === 'stop' ? 'destructive' : 'muted'}>
                      {selectedConvo.replyClassification === 'interested' ? 'Interested' : selectedConvo.replyClassification === 'stop' ? 'Opted Out' : 'Replied'}
                    </Badge>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {threadLoading ? (
                    <div className="text-center text-muted-foreground text-sm py-8">Loading messages...</div>
                  ) : thread.length === 0 ? (
                    <div className="text-center text-muted-foreground text-sm py-8">No messages in this conversation yet.</div>
                  ) : (
                    thread.map(msg => (
                      <div key={msg.id} className={`flex ${msg.type === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[75%] rounded-xl px-4 py-2.5 ${
                          msg.type === 'outbound'
                            ? 'bg-primary text-white rounded-br-sm'
                            : 'bg-muted rounded-bl-sm'
                        }`}>
                          <p className="text-sm whitespace-pre-wrap">{msg.body}</p>
                          <div className={`flex items-center gap-2 mt-1 ${msg.type === 'outbound' ? 'justify-end' : ''}`}>
                            <span className={`text-xs ${msg.type === 'outbound' ? 'text-white/60' : 'text-muted-foreground'}`}>
                              {new Date(msg.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {msg.type === 'outbound' && msg.sendType && (
                              <span className="text-xs text-white/60">· {msg.sendType}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Send Message */}
                <div className="p-3 border-t border-border">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                      placeholder="Type a message..."
                      className="flex-1 border border-border rounded-lg px-4 py-2.5 text-sm bg-background"
                    />
                    <button
                      onClick={handleSend}
                      disabled={sending || !newMessage.trim()}
                      className="px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                    >
                      {sending ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Qualified Tab */}
      {tab === 'qualified' && (
        <>
          <div className="mb-4">
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by phone or name..."
              className="w-full max-w-sm border border-border rounded-lg px-4 py-2 bg-background" />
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
                  (contacts as unknown as Array<{id: string; phone: string; first_name: string; last_name: string; reply_body: string; status: string; reply_date: string}>).map((c) => (
                    <tr key={c.id} className="border-b border-border hover:bg-muted/30">
                      <td className="px-6 py-4 font-mono text-sm">{c.phone}</td>
                      <td className="px-6 py-4 text-sm">{[c.first_name, c.last_name].filter(Boolean).join(' ') || '—'}</td>
                      <td className="px-6 py-4 text-sm max-w-xs truncate">{c.reply_body || '—'}</td>
                      <td className="px-6 py-4"><Badge variant={c.status === 'converted' ? 'success' : c.status === 'new' ? 'primary' : 'muted'}>{c.status}</Badge></td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">{c.reply_date ? new Date(c.reply_date).toLocaleDateString() : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalContacts > 0 && (
            <Pagination currentPage={page} total={totalContacts} pages={totalPages} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}
