import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function POST(req: NextRequest) {
  const payload = await req.json();
  const message = payload.message || payload;
  const eventType = message.type || '';
  const call = message.call || {};
  const vapiCallId = call.id || '';

  await supabaseAdmin.from('voice_call_events').insert({
    vapi_call_id: vapiCallId,
    event_type: eventType,
    raw_payload: payload,
  });

  if (eventType === 'status-update' && vapiCallId) {
    const status = call.status || '';
    const updates: Record<string, unknown> = { status };

    if (status === 'ended') {
      updates.ended_at = new Date().toISOString();
      updates.ended_reason = call.endedReason || null;
      updates.duration_seconds = call.duration ? Math.round(call.duration) : null;
    }

    const { data: existing } = await supabaseAdmin
      .from('voice_calls')
      .select('id, contact_id, list_id')
      .eq('vapi_call_id', vapiCallId)
      .single();

    if (existing) {
      await supabaseAdmin.from('voice_calls').update(updates).eq('id', existing.id);

      if (status === 'ended' && existing.contact_id) {
        const endedReason = call.endedReason || '';
        let contactStatus: string = 'completed';
        if (endedReason.includes('no-answer') || endedReason.includes('customer-did-not-answer')) {
          contactStatus = 'failed';
        }

        const { data: contactRow } = await supabaseAdmin
          .from('voice_call_list_contacts')
          .select('attempts, max_attempts')
          .eq('id', existing.contact_id)
          .single();

        if (contactRow && contactStatus === 'failed' && contactRow.attempts < contactRow.max_attempts) {
          contactStatus = 'pending';
        }

        await supabaseAdmin
          .from('voice_call_list_contacts')
          .update({ status: contactStatus })
          .eq('id', existing.contact_id);
      }
    }
  }

  if (eventType === 'end-of-call-report' && vapiCallId) {
    const artifact = message.artifact || call.artifact || {};
    const updates: Record<string, unknown> = {
      transcript: artifact.transcript || null,
      recording_url: artifact.recordingUrl || null,
      stereo_recording_url: artifact.stereoRecordingUrl || null,
      cost: message.cost || call.cost || null,
    };

    await supabaseAdmin.from('voice_calls').update(updates).eq('vapi_call_id', vapiCallId);
  }

  return NextResponse.json({ received: true });
}
