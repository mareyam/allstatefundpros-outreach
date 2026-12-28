import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [
      smsMessages,
      replies,
      suppressions,
      campaigns,
      voiceCalls,
    ] = await Promise.all([
      supabaseAdmin.from('sms_messages').select('status', { count: 'exact', head: false }),
      supabaseAdmin.from('sms_replies').select('classification', { count: 'exact', head: false }),
      supabaseAdmin.from('sms_suppressions').select('id', { count: 'exact', head: true }),
      supabaseAdmin.from('sms_campaigns').select('status', { count: 'exact', head: false }),
      supabaseAdmin.from('voice_calls').select('status, outcome', { count: 'exact', head: false }),
    ]);

    const msgs = smsMessages.data || [];
    const reps = replies.data || [];
    const calls = voiceCalls.data || [];
    const camps = campaigns.data || [];

    return NextResponse.json({
      total_sms_sent: msgs.filter((m) => m.status !== 'pending').length,
      total_delivered: msgs.filter((m) => m.status === 'delivered').length,
      total_failed: msgs.filter((m) => m.status === 'failed').length,
      total_replies: reps.length,
      total_interested: reps.filter((r) => r.classification === 'interested').length,
      total_not_interested: reps.filter((r) => r.classification === 'not_interested').length,
      total_opted_out: suppressions.count || 0,
      total_voice_calls: calls.length,
      total_successful_calls: calls.filter((c) => c.outcome === 'interested' || c.outcome === 'completed').length,
      active_campaigns: camps.filter((c) => c.status === 'active').length,
    });
  } catch {
    return NextResponse.json({
      total_sms_sent: 0, total_delivered: 0, total_failed: 0,
      total_replies: 0, total_interested: 0, total_not_interested: 0,
      total_opted_out: 0, total_voice_calls: 0, total_successful_calls: 0,
      active_campaigns: 0,
    });
  }
}
