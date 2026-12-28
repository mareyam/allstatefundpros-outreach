import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data: campaigns } = await supabaseAdmin
    .from('sms_campaigns')
    .select('id')
    .eq('status', 'active');

  if (!campaigns || campaigns.length === 0) {
    return NextResponse.json({ message: 'No active campaigns' });
  }

  const results = [];

  for (const campaign of campaigns) {
    const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignId: campaign.id, sendType: 'morning' }),
    });
    const data = await res.json();
    results.push({ campaignId: campaign.id, ...data });
  }

  return NextResponse.json({ results });
}
