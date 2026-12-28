'use client';

import { useEffect, useState } from 'react';
import StatCard from '@/components/ui/StatCard';
import type { DashboardStats } from '@/lib/types';

const defaultStats: DashboardStats = {
  total_sms_sent: 0,
  total_delivered: 0,
  total_failed: 0,
  total_replies: 0,
  total_interested: 0,
  total_not_interested: 0,
  total_opted_out: 0,
  total_voice_calls: 0,
  total_successful_calls: 0,
  active_campaigns: 0,
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>(defaultStats);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const res = await fetch('/api/stats');
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch {
        // Stats will show zeros if API not connected yet
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground mt-1">Overview of your outreach campaigns</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-6 animate-pulse">
              <div className="h-4 bg-muted rounded w-24 mb-3" />
              <div className="h-8 bg-muted rounded w-16" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <h2 className="text-lg font-semibold mb-4">SMS Campaigns</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard label="Total SMS Sent" value={stats.total_sms_sent} />
            <StatCard label="Delivered" value={stats.total_delivered} />
            <StatCard label="Failed" value={stats.total_failed} />
            <StatCard label="Replies Received" value={stats.total_replies} />
            <StatCard label="Interested Contacts" value={stats.total_interested} />
            <StatCard label="Not Interested" value={stats.total_not_interested} />
            <StatCard label="Opt-outs" value={stats.total_opted_out} />
            <StatCard label="Active Campaigns" value={stats.active_campaigns} />
          </div>

          <h2 className="text-lg font-semibold mb-4">Voice AI</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Calls" value={stats.total_voice_calls} />
            <StatCard label="Successful Calls" value={stats.total_successful_calls} />
          </div>
        </>
      )}
    </div>
  );
}
