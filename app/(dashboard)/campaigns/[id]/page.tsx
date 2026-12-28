'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import StatCard from '@/components/ui/StatCard';
import type { SmsCampaign, CampaignStats } from '@/lib/types';

const statusVariant: Record<string, 'success' | 'warning' | 'primary' | 'muted'> = {
  draft: 'muted',
  active: 'success',
  paused: 'warning',
  completed: 'primary',
};

export default function CampaignDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [campaign, setCampaign] = useState<SmsCampaign | null>(null);
  const [stats, setStats] = useState<CampaignStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    try {
      const [campRes, statsRes] = await Promise.all([
        fetch(`/api/campaigns/${id}`),
        fetch(`/api/campaigns/${id}/contacts?stats=true`),
      ]);
      if (campRes.ok) setCampaign(await campRes.json());
      if (statsRes.ok) setStats(await statsRes.json());
    } catch { /* not connected */ }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [id]);

  async function handleAction(action: 'start' | 'pause') {
    setActionLoading(true);
    try {
      await fetch(`/api/campaigns/${id}/${action}`, { method: 'POST' });
      await load();
    } catch { /* */ }
    finally { setActionLoading(false); }
  }

  if (loading) return <div className="text-muted-foreground">Loading campaign...</div>;
  if (!campaign) return <div className="text-destructive">Campaign not found</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{campaign.name}</h1>
            <Badge variant={statusVariant[campaign.status]}>{campaign.status}</Badge>
          </div>
          <p className="text-muted-foreground mt-1">
            Created {new Date(campaign.created_at).toLocaleDateString()}
          </p>
        </div>
        <div className="flex gap-2">
          {campaign.status === 'draft' && (
            <Button onClick={() => handleAction('start')} disabled={actionLoading}>Start Campaign</Button>
          )}
          {campaign.status === 'active' && (
            <Button variant="warning" onClick={() => handleAction('pause')} disabled={actionLoading}>Pause</Button>
          )}
          {campaign.status === 'paused' && (
            <Button onClick={() => handleAction('start')} disabled={actionLoading}>Resume</Button>
          )}
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <StatCard label="Total Sent" value={stats.total_sent} />
          <StatCard label="Delivered" value={stats.delivered} />
          <StatCard label="Failed" value={stats.failed} />
          <StatCard label="Replies" value={stats.replies} />
          <StatCard label="Interested" value={stats.interested} />
          <StatCard label="Not Interested" value={stats.not_interested} />
          <StatCard label="Opted Out" value={stats.opted_out} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-card rounded-xl border border-border p-6">
          <h3 className="font-semibold mb-4">Morning Message</h3>
          <p className="text-sm text-muted-foreground mb-2">Sends at {campaign.morning_time}</p>
          <div className="bg-muted rounded-lg p-4 text-sm whitespace-pre-wrap">{campaign.morning_message}</div>
        </div>
        <div className="bg-card rounded-xl border border-border p-6">
          <h3 className="font-semibold mb-4">Evening Message</h3>
          <p className="text-sm text-muted-foreground mb-2">Sends at {campaign.evening_time}</p>
          <div className="bg-muted rounded-lg p-4 text-sm whitespace-pre-wrap">{campaign.evening_message}</div>
        </div>
      </div>

      <div className="bg-card rounded-xl border border-border p-6 mt-6">
        <h3 className="font-semibold mb-4">Campaign Settings</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div><span className="text-muted-foreground">Daily Limit:</span> {campaign.daily_limit.toLocaleString()}</div>
          <div><span className="text-muted-foreground">Batch Size:</span> {campaign.batch_size}</div>
          <div><span className="text-muted-foreground">Batch Delay:</span> {campaign.batch_delay_ms}ms</div>
          <div><span className="text-muted-foreground">Response Window:</span> {campaign.response_window_hours}h</div>
          <div><span className="text-muted-foreground">From Number:</span> {campaign.sendillo_from_number}</div>
          <div><span className="text-muted-foreground">Total Uploaded:</span> {campaign.total_uploaded.toLocaleString()}</div>
          <div><span className="text-muted-foreground">Total Eligible:</span> {campaign.total_eligible.toLocaleString()}</div>
        </div>
      </div>
    </div>
  );
}
