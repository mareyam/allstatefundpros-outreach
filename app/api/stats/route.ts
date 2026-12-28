import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    console.log(`[Stats API] GET — Fetching dashboard stats (6 parallel queries)`);
    const [
      smsMessages,
      replies,
      suppressions,
      campaigns,
      voiceCalls,
      campaignContacts,
    ] = await Promise.all([
      supabaseAdmin.from('sms_messages').select('status, direction, created_at'),
      supabaseAdmin.from('sms_replies').select('classification, created_at'),
      supabaseAdmin.from('sms_suppressions').select('id, reason', { count: 'exact', head: false }),
      supabaseAdmin.from('sms_campaigns').select('status', { count: 'exact', head: false }),
      supabaseAdmin.from('voice_calls').select('status, outcome, created_at'),
      supabaseAdmin.from('sms_campaign_contacts').select('eligible', { count: 'exact', head: false }),
    ]);

    console.log(`[Stats API] Queries complete — messages: ${smsMessages.data?.length || 0}, replies: ${replies.data?.length || 0}, campaigns: ${campaigns.data?.length || 0}, contacts: ${campaignContacts.data?.length || 0}, calls: ${voiceCalls.data?.length || 0}`);
    const msgs = smsMessages.data || [];
    const reps = replies.data || [];
    const calls = voiceCalls.data || [];
    const camps = campaigns.data || [];
    const supps = suppressions.data || [];
    const contacts = campaignContacts.data || [];

    const outbound = msgs.filter(m => m.direction === 'outbound');
    const inbound = msgs.filter(m => m.direction === 'inbound');

    const dailyMap: Record<string, { outbound: number; inbound: number; responses: number }> = {};
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      dailyMap[key] = { outbound: 0, inbound: 0, responses: 0 };
    }

    for (const m of msgs) {
      const day = m.created_at?.split('T')[0];
      if (day && dailyMap[day]) {
        if (m.direction === 'outbound') dailyMap[day].outbound++;
        else dailyMap[day].inbound++;
      }
    }

    for (const r of reps) {
      const day = r.created_at?.split('T')[0];
      if (day && dailyMap[day]) {
        dailyMap[day].responses++;
      }
    }

    const daily = Object.entries(dailyMap).map(([date, counts]) => ({
      date,
      label: new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' }),
      ...counts,
    }));

    const totalOutbound = outbound.length;
    const totalInbound = inbound.length;
    const totalDelivered = outbound.filter(m => m.status === 'delivered').length;
    const totalFailed = outbound.filter(m => m.status === 'failed').length;
    const totalSent = outbound.filter(m => m.status === 'sent' || m.status === 'delivered').length;
    const optOutCount = supps.filter(s => s.reason === 'opt_out' || s.reason === 'stop_keyword').length;
    const optInCount = reps.filter(r => r.classification === 'interested').length;
    const optOutPct = totalOutbound > 0 ? ((optOutCount / totalOutbound) * 100).toFixed(2) : '0.00';
    const segments = Math.ceil(totalOutbound * 1.5);
    const avgDailyResponses = reps.length > 0 ? Math.round(reps.length / 7) : 0;

    return NextResponse.json({
      outbounds: totalOutbound,
      inbounds: totalInbound,
      segments,
      optOutPct: parseFloat(optOutPct),
      optIn: optInCount,
      optOut: optOutCount,
      totalDelivered,
      totalFailed,
      totalSent,
      deliveryRate: totalSent > 0 ? parseFloat(((totalDelivered / totalSent) * 100).toFixed(1)) : 0,
      failedRate: totalSent > 0 ? parseFloat(((totalFailed / totalSent) * 100).toFixed(1)) : 0,
      totalReplies: reps.length,
      outboundMessages: totalOutbound,
      avgDailyResponses,
      activeCampaigns: camps.filter(c => c.status === 'active').length,
      totalCampaigns: camps.length,
      totalContacts: contacts.length,
      eligibleContacts: contacts.filter(c => c.eligible).length,
      totalVoiceCalls: calls.length,
      successfulCalls: calls.filter(c => c.outcome === 'interested' || c.outcome === 'completed').length,
      daily,
    });
  } catch {
    return NextResponse.json({
      outbounds: 0, inbounds: 0, segments: 0, optOutPct: 0,
      optIn: 0, optOut: 0, totalDelivered: 0, totalFailed: 0,
      totalSent: 0, deliveryRate: 0, failedRate: 0, totalReplies: 0,
      outboundMessages: 0, avgDailyResponses: 0, activeCampaigns: 0,
      totalCampaigns: 0, totalContacts: 0, eligibleContacts: 0,
      totalVoiceCalls: 0, successfulCalls: 0, daily: [],
    });
  }
}
