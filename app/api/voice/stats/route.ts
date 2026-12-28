import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { count: totalRecords } = await supabaseAdmin
      .from('voice_call_list_contacts')
      .select('*', { count: 'exact', head: true });

    const { data: calls } = await supabaseAdmin
      .from('voice_calls')
      .select('status, duration_seconds, ended_reason, outcome');

    const callAttempts = calls?.length || 0;
    const connected = calls?.filter(c => c.duration_seconds && c.duration_seconds > 0).length || 0;
    const failed = calls?.filter(c => c.ended_reason?.includes('error')).length || 0;
    const totalDuration = calls?.reduce((sum, c) => sum + (c.duration_seconds || 0), 0) || 0;
    const connectRate = callAttempts > 0 ? Math.round((connected / callAttempts) * 100) : null;

    return NextResponse.json({
      totalRecords: totalRecords || 0,
      convertedOrClosed: 0,
      callAttempts,
      uniqueRecords: callAttempts,
      connected,
      liveConversations: 0,
      connectRate,
      canceledLines: 0,
      abandoned: 0,
      voicemail: 0,
      talkTimeSeconds: totalDuration,
      qualified: 0,
      callbacks: 0,
      skippedIneligible: failed,
    });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}
