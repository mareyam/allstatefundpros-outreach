'use client';

import { useEffect, useState } from 'react';

interface DailyData {
  date: string;
  label: string;
  outbound: number;
  inbound: number;
  responses: number;
}

interface Stats {
  outbounds: number;
  inbounds: number;
  segments: number;
  optOutPct: number;
  optIn: number;
  optOut: number;
  totalDelivered: number;
  totalFailed: number;
  totalSent: number;
  deliveryRate: number;
  failedRate: number;
  totalReplies: number;
  outboundMessages: number;
  avgDailyResponses: number;
  activeCampaigns: number;
  totalCampaigns: number;
  totalContacts: number;
  eligibleContacts: number;
  totalVoiceCalls: number;
  successfulCalls: number;
  daily: DailyData[];
}

function BarChart({ data }: { data: DailyData[] }) {
  const maxOut = Math.max(...data.map(d => d.outbound), 1);
  const maxIn = Math.max(...data.map(d => d.inbound), 1);
  const maxVal = Math.max(maxOut, maxIn);
  const chartHeight = 180;

  return (
    <div className="flex items-end gap-3 h-[200px] px-2">
      {data.map((d) => (
        <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
          <div className="flex items-end gap-1 w-full" style={{ height: chartHeight }}>
            <div
              className="flex-1 bg-emerald-400 rounded-t-sm min-h-[2px]"
              style={{ height: maxVal > 0 ? Math.max(2, (d.inbound / maxVal) * chartHeight) : 2 }}
              title={`Inbound: ${d.inbound}`}
            />
            <div
              className="flex-1 bg-orange-400 rounded-t-sm min-h-[2px]"
              style={{ height: maxVal > 0 ? Math.max(2, (d.outbound / maxVal) * chartHeight) : 2 }}
              title={`Outbound: ${d.outbound}`}
            />
          </div>
          <span className="text-xs text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

function LineChart({ data }: { data: DailyData[] }) {
  const maxVal = Math.max(...data.map(d => d.responses), 1);
  const w = 300;
  const h = 140;
  const pad = 20;

  const points = data.map((d, i) => ({
    x: pad + (i / Math.max(data.length - 1, 1)) * (w - 2 * pad),
    y: h - pad - (d.responses / maxVal) * (h - 2 * pad),
  }));

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaD = pathD + ` L ${points[points.length - 1]?.x || 0} ${h - pad} L ${points[0]?.x || 0} ${h - pad} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[160px]">
      <defs>
        <linearGradient id="areaGrad" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill="url(#areaGrad)" />
      <path d={pathD} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill="#10b981" />
      ))}
      {data.map((d, i) => (
        <text key={i} x={points[i].x} y={h - 4} textAnchor="middle" className="text-[9px] fill-muted-foreground">{d.label}</text>
      ))}
    </svg>
  );
}

function DonutChart({ delivered, failed }: { delivered: number; failed: number }) {
  const total = delivered + failed || 1;
  const deliveredPct = (delivered / total) * 100;
  const r = 40;
  const c = 2 * Math.PI * r;
  const deliveredLen = (deliveredPct / 100) * c;
  const failedLen = c - deliveredLen;

  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="w-24 h-24">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#ef4444" strokeWidth="10" strokeDasharray={`${failedLen} ${c}`} strokeDashoffset="0" transform="rotate(-90 50 50)" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#22c55e" strokeWidth="10" strokeDasharray={`${deliveredLen} ${c}`} strokeDashoffset={`-${failedLen}`} transform="rotate(-90 50 50)" />
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="text-xs font-bold fill-foreground">{deliveredPct.toFixed(0)}%</text>
      </svg>
      <div className="space-y-2 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-green-500" />
          <span>Delivered {deliveredPct.toFixed(1)}%</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <span>Failed {(100 - deliveredPct).toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const res = await fetch('/api/stats');
        if (res.ok) setStats(await res.json());
      } catch { /* */ }
      finally { setLoading(false); }
    }
    loadStats();
  }, []);

  function handleRefresh() {
    setLoading(true);
    fetch('/api/stats').then(r => r.json()).then(setStats).finally(() => setLoading(false));
  }

  if (loading) {
    return (
      <div>
        <h1 className="text-2xl font-bold mb-8">Dashboard - Overview</h1>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-5 animate-pulse">
              <div className="h-3 bg-muted rounded w-16 mb-3" />
              <div className="h-7 bg-muted rounded w-12" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const s = stats || {
    outbounds: 0, inbounds: 0, segments: 0, optOutPct: 0, optIn: 0, optOut: 0,
    totalDelivered: 0, totalFailed: 0, totalSent: 0, deliveryRate: 0, failedRate: 0,
    totalReplies: 0, outboundMessages: 0, avgDailyResponses: 0, activeCampaigns: 0,
    totalCampaigns: 0, totalContacts: 0, eligibleContacts: 0,
    totalVoiceCalls: 0, successfulCalls: 0, daily: [],
  };

  const topCards = [
    { label: 'Outbounds', value: s.outbounds.toLocaleString(), color: 'text-blue-600', bg: 'bg-blue-50', icon: '↗' },
    { label: 'Inbounds', value: s.inbounds.toLocaleString(), color: 'text-emerald-600', bg: 'bg-emerald-50', icon: '↙' },
    { label: 'Segments', value: s.segments.toLocaleString(), color: 'text-indigo-600', bg: 'bg-indigo-50', icon: '≡' },
    { label: 'Opt Out %', value: `${s.optOutPct}%`, color: 'text-orange-600', bg: 'bg-orange-50', icon: '%' },
    { label: 'Opt In', value: s.optIn.toLocaleString(), color: 'text-teal-600', bg: 'bg-teal-50', icon: '✓' },
    { label: 'Opt Out', value: s.optOut.toLocaleString(), color: 'text-red-600', bg: 'bg-red-50', icon: '✕' },
  ];

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-2xl font-bold">Dashboard - Overview</h1>
          <p className="text-sm text-muted-foreground mt-1">All Campaigns • Past 7 days</p>
        </div>
        <button
          onClick={handleRefresh}
          className="px-4 py-2 bg-card border border-border rounded-lg text-sm hover:bg-muted transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Top stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
        {topCards.map((card) => (
          <div key={card.label} className="bg-card rounded-xl border border-border p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className={`w-8 h-8 ${card.bg} ${card.color} rounded-lg flex items-center justify-center text-sm font-bold`}>
                {card.icon}
              </span>
              <span className="text-sm text-muted-foreground">{card.label}</span>
            </div>
            <p className="text-2xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Inbound & Outbound chart */}
        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-lg font-semibold mb-1">Inbound & Outbound</h2>
          <div className="flex items-center gap-4 mb-4 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-400" /> Inbound
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-orange-400" /> Outbound
            </span>
          </div>
          {s.daily.length > 0 ? (
            <BarChart data={s.daily} />
          ) : (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-sm">No data yet</div>
          )}
        </div>

        {/* Engagement Insights */}
        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-lg font-semibold mb-4">Engagement Insights</h2>
          <div className="mb-4">
            <p className="text-sm text-muted-foreground">Responses Received</p>
            <p className="text-4xl font-bold">{s.totalReplies.toLocaleString()}</p>
          </div>
          {s.daily.length > 0 ? (
            <LineChart data={s.daily} />
          ) : (
            <div className="h-[160px] flex items-center justify-center text-muted-foreground text-sm">No data yet</div>
          )}
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-1">
                <span className="text-blue-500">↗</span> Outbound Messages
              </div>
              <p className="text-xl font-bold">{s.outboundMessages.toLocaleString()}</p>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-1">
                <span className="text-emerald-500">📅</span> Avg Daily Responses
              </div>
              <p className="text-xl font-bold">{s.avgDailyResponses}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {/* Traffic Distribution */}
        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-lg font-semibold mb-4">Traffic Distribution</h2>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Outbound</span>
                <span className="text-muted-foreground">{s.outbounds.toLocaleString()}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-3">
                <div
                  className="bg-orange-400 h-3 rounded-full"
                  style={{ width: `${(s.outbounds / Math.max(s.outbounds + s.inbounds, 1)) * 100}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Inbound</span>
                <span className="text-muted-foreground">{s.inbounds.toLocaleString()}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-3">
                <div
                  className="bg-emerald-400 h-3 rounded-full"
                  style={{ width: `${(s.inbounds / Math.max(s.outbounds + s.inbounds, 1)) * 100}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Replies</span>
                <span className="text-muted-foreground">{s.totalReplies.toLocaleString()}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-3">
                <div
                  className="bg-blue-400 h-3 rounded-full"
                  style={{ width: `${(s.totalReplies / Math.max(s.outbounds + s.inbounds, 1)) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Delivery / Failed Rate */}
        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-lg font-semibold mb-4">Delivery / Failed Rate</h2>
          <DonutChart delivered={s.totalDelivered} failed={s.totalFailed} />
          <div className="grid grid-cols-2 gap-2 mt-4 text-center text-sm">
            <div className="bg-green-50 rounded-lg p-2">
              <p className="font-bold text-green-700">{s.totalDelivered.toLocaleString()}</p>
              <p className="text-green-600 text-xs">Delivered</p>
            </div>
            <div className="bg-red-50 rounded-lg p-2">
              <p className="font-bold text-red-700">{s.totalFailed.toLocaleString()}</p>
              <p className="text-red-600 text-xs">Failed</p>
            </div>
          </div>
        </div>

        {/* Campaigns & Voice */}
        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-lg font-semibold mb-4">Campaigns & Activity</h2>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                <span className="text-blue-600 text-lg">◆</span>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Active Campaigns</p>
                <p className="text-xl font-bold">{s.activeCampaigns}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center">
                <span className="text-indigo-600 text-lg">◇</span>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Campaigns</p>
                <p className="text-xl font-bold">{s.totalCampaigns}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-50 rounded-lg flex items-center justify-center">
                <span className="text-emerald-600 text-lg">📞</span>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Voice Calls</p>
                <p className="text-xl font-bold">{s.totalVoiceCalls}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-teal-50 rounded-lg flex items-center justify-center">
                <span className="text-teal-600 text-lg">👥</span>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Contacts</p>
                <p className="text-xl font-bold">{s.totalContacts.toLocaleString()}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
