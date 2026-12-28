'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { SmsCampaign } from '@/lib/types';

const statusVariant: Record<string, 'success' | 'warning' | 'primary' | 'muted' | 'destructive'> = {
  draft: 'muted',
  active: 'success',
  paused: 'warning',
  completed: 'primary',
};

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<SmsCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/campaigns');
        if (res.ok) setCampaigns(await res.json());
      } catch { /* API not connected yet */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">SMS Campaigns</h1>
          <p className="text-muted-foreground mt-1">Create and manage bulk SMS campaigns</p>
        </div>
        <Link href="/campaigns/new">
          <Button>+ New Campaign</Button>
        </Link>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Campaign</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Contacts</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Schedule</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Created</th>
              <th className="px-6 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">Loading...</td>
              </tr>
            ) : campaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                  No campaigns yet. Create your first campaign to get started.
                </td>
              </tr>
            ) : (
              campaigns.map((campaign) => (
                <tr key={campaign.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-4">
                    <Link href={`/campaigns/${campaign.id}`} className="font-medium text-primary hover:underline">
                      {campaign.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4">
                    <Badge variant={statusVariant[campaign.status]}>{campaign.status}</Badge>
                  </td>
                  <td className="px-6 py-4 text-sm">{campaign.total_eligible.toLocaleString()} eligible</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">
                    {campaign.morning_time} / {campaign.evening_time}
                  </td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">
                    {new Date(campaign.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link href={`/campaigns/${campaign.id}`}>
                      <Button variant="ghost" size="sm">View</Button>
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
