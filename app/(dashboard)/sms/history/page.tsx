'use client';

import { useEffect, useState, useCallback } from 'react';
import Badge from '@/components/ui/Badge';

interface Analytics {
  totalOutbound: number;
  delivered: number;
  failed: number;
  pendingDlr: number;
  inbound: number;
  totalSegments: number;
  deliveryRate: number;
}

interface Message {
  id: string;
  phone: string;
  name: string | null;
  body: string;
  status: string;
  sendType: string;
  campaignName: string;
  providerId: string | null;
  createdAt: string;
}

interface CampaignBreakdown {
  name: string;
  sent: number;
  failed: number;
}

type FilterPreset = 'today' | '7days' | '30days' | 'custom';

function formatDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

export default function SmsHistoryPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [campaignBreakdown, setCampaignBreakdown] = useState<CampaignBreakdown[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const today = formatDate(new Date());
  const [filter, setFilter] = useState<FilterPreset>('today');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  const applyFilter = useCallback((preset: FilterPreset) => {
    setFilter(preset);
    const now = new Date();
    if (preset === 'today') {
      setFromDate(formatDate(now));
      setToDate(formatDate(now));
    } else if (preset === '7days') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      setFromDate(formatDate(d));
      setToDate(formatDate(now));
    } else if (preset === '30days') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      setFromDate(formatDate(d));
      setToDate(formatDate(now));
    }
    setPage(1);
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sms/history?from=${fromDate}&to=${toDate}&page=${page}`);
      const data = await res.json();
      setAnalytics(data.analytics);
      setMessages(data.messages || []);
      setCampaignBreakdown(data.campaignBreakdown || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (e) {
      console.error('Failed to fetch history:', e);
    }
    setLoading(false);
  }, [fromDate, toDate, page]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">SMS History</h1>
          <p className="text-muted-foreground text-sm">View sent messages and delivery analytics</p>
        </div>
      </div>

      {/* Date Filters */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        <button
          onClick={() => applyFilter('today')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            filter === 'today' ? 'bg-primary text-white' : 'bg-muted text-foreground hover:bg-muted/80'
          }`}
        >
          Today
        </button>
        <button
          onClick={() => applyFilter('7days')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            filter === '7days' ? 'bg-primary text-white' : 'bg-muted text-foreground hover:bg-muted/80'
          }`}
        >
          Last 7 Days
        </button>
        <button
          onClick={() => applyFilter('30days')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            filter === '30days' ? 'bg-primary text-white' : 'bg-muted text-foreground hover:bg-muted/80'
          }`}
        >
          Last 30 Days
        </button>
        <button
          onClick={() => setFilter('custom')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            filter === 'custom' ? 'bg-primary text-white' : 'bg-muted text-foreground hover:bg-muted/80'
          }`}
        >
          Custom
        </button>
        {filter === 'custom' && (
          <div className="flex items-center gap-2 ml-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
              className="px-2 py-1.5 rounded-lg border border-border bg-card text-sm"
            />
            <span className="text-muted-foreground text-sm">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPage(1); }}
              className="px-2 py-1.5 rounded-lg border border-border bg-card text-sm"
            />
          </div>
        )}
      </div>

      {/* Analytics Cards */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          <StatCard label="Total Outbound" value={analytics.totalOutbound} />
          <StatCard label="Delivered" value={analytics.delivered} color="text-green-500" />
          <StatCard label="Failed" value={analytics.failed} color="text-red-500" />
          <StatCard label="Pending DLR" value={analytics.pendingDlr} color="text-yellow-500" />
          <StatCard label="Inbound" value={analytics.inbound} color="text-blue-500" />
          <StatCard label="Segments" value={analytics.totalSegments} />
          <StatCard label="Delivery %" value={`${analytics.deliveryRate}%`} color={analytics.deliveryRate >= 80 ? 'text-green-500' : 'text-red-500'} />
        </div>
      )}

      {/* Campaign Breakdown */}
      {campaignBreakdown.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 mb-6">
          <h3 className="text-sm font-semibold mb-3">Campaign Breakdown</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {campaignBreakdown.map((c, i) => (
              <div key={i} className="flex items-center justify-between bg-muted/50 rounded-lg px-3 py-2">
                <span className="text-sm font-medium truncate mr-2">{c.name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm text-green-500">{c.sent} sent</span>
                  {c.failed > 0 && <span className="text-sm text-red-500">{c.failed} failed</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Messages Table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-semibold">Sent Messages ({total})</h3>
          <div className="text-xs text-muted-foreground">
            {fromDate === toDate ? fromDate : `${fromDate} — ${toDate}`}
          </div>
        </div>

        {loading ? (
          <div className="text-center text-muted-foreground text-sm py-12">Loading...</div>
        ) : messages.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-12">No messages found for this period.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Phone</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Message</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Type</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Campaign</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Sendillo ID</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Sent At</th>
                </tr>
              </thead>
              <tbody>
                {messages.map(msg => (
                  <tr key={msg.id} className="border-b border-border hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-xs">{msg.phone}</td>
                    <td className="px-4 py-2.5">{msg.name || '—'}</td>
                    <td className="px-4 py-2.5 max-w-[200px] truncate" title={msg.body}>{msg.body?.substring(0, 50)}...</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={msg.status === 'sent' ? 'success' : 'destructive'}>
                        {msg.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={msg.sendType === 'manual' ? 'muted' : 'default'}>
                        {msg.sendType}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{msg.campaignName}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{msg.providerId || '—'}</td>
                    <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">
                      {new Date(msg.createdAt).toLocaleString(undefined, {
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-sm text-muted-foreground">{page}/{totalPages}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-3">
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className={`text-xl font-bold ${color || ''}`}>{typeof value === 'number' ? value.toLocaleString() : value}</div>
    </div>
  );
}
