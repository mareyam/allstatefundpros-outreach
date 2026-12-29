import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const contactId = url.searchParams.get('contactId');

    const formData = await request.formData();
    const callSid = formData.get('CallSid') as string;
    const callStatus = formData.get('CallStatus') as string;
    const callDuration = formData.get('CallDuration') as string | null;
    const answeredBy = formData.get('AnsweredBy') as string | null;

    // Map Twilio status to our status
    const statusMap: Record<string, string> = {
      queued: 'queued',
      initiated: 'queued',
      ringing: 'ringing',
      'in-progress': 'in-progress',
      completed: 'ended',
      busy: 'ended',
      'no-answer': 'ended',
      failed: 'ended',
      canceled: 'ended',
    };

    const mappedStatus = statusMap[callStatus] || 'ended';

    // Determine outcome for ended calls
    let outcome: string | null = null;
    if (mappedStatus === 'ended') {
      if (callStatus === 'busy') outcome = 'no_answer';
      else if (callStatus === 'no-answer') outcome = 'no_answer';
      else if (callStatus === 'failed') outcome = 'error';
      else if (callStatus === 'canceled') outcome = 'no_answer';
      else if (answeredBy === 'machine_start' || answeredBy === 'fax') outcome = 'voicemail';
      else if (callStatus === 'completed') outcome = 'completed';
    }

    // Update call record
    const updateData: Record<string, unknown> = {
      status: mappedStatus,
    };

    if (callDuration) {
      updateData.duration_seconds = parseInt(callDuration, 10);
    }

    if (outcome) {
      updateData.outcome = outcome;
      updateData.ended_at = new Date().toISOString();
      if (outcome === 'voicemail') {
        updateData.ended_reason = 'voicemail';
      } else if (outcome === 'no_answer') {
        updateData.ended_reason = callStatus;
      }
    }

    await supabase
      .from('voice_calls')
      .update(updateData)
      .eq('vapi_call_id', callSid);

    // Update contact status for terminal states
    if (contactId && mappedStatus === 'ended' && outcome !== 'completed') {
      // For non-connected calls (voicemail, no answer, failed), mark contact appropriately
      const contactStatus = outcome === 'error' ? 'failed' : 'completed';
      await supabase
        .from('voice_call_list_contacts')
        .update({ status: contactStatus })
        .eq('id', contactId);
    }

    return new NextResponse('<Response/>', {
      headers: { 'Content-Type': 'text/xml' },
    });
  } catch {
    return new NextResponse('<Response/>', {
      headers: { 'Content-Type': 'text/xml' },
    });
  }
}
