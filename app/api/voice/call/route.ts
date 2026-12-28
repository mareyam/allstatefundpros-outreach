import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createOutboundCall, getCall } from '@/lib/vapi';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get('sync') === 'true') {
    return syncCallStatuses();
  }

  if (searchParams.get('list') !== 'true') {
    return NextResponse.json({ error: 'Use ?list=true' }, { status: 400 });
  }

  const status = searchParams.get('status');
  const outcome = searchParams.get('outcome');
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  let query = supabaseAdmin
    .from('voice_calls')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (status) query = query.eq('status', status);
  if (outcome) query = query.eq('outcome', outcome);
  if (from) query = query.gte('created_at', from);
  if (to) query = query.lte('created_at', `${to}T23:59:59.999Z`);

  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

async function syncCallStatuses() {
  const { data: pendingCalls } = await supabaseAdmin
    .from('voice_calls')
    .select('id, vapi_call_id')
    .in('status', ['queued', 'ringing', 'in-progress'])
    .not('vapi_call_id', 'is', null);

  if (!pendingCalls || pendingCalls.length === 0) {
    return NextResponse.json({ synced: 0, message: 'No pending calls to sync' });
  }

  let synced = 0;
  for (const call of pendingCalls) {
    try {
      const vapiCall = await getCall(call.vapi_call_id!);
      const updates: Record<string, unknown> = { status: vapiCall.status };

      if (vapiCall.endedAt) updates.ended_at = vapiCall.endedAt;
      if (vapiCall.endedReason) updates.ended_reason = vapiCall.endedReason;
      if (vapiCall.cost !== undefined) updates.cost = vapiCall.cost;

      const recordingUrl = vapiCall.artifact?.recordingUrl || vapiCall.recordingUrl;
      const stereoUrl = vapiCall.artifact?.stereoRecordingUrl || vapiCall.stereoRecordingUrl;
      const transcript = vapiCall.artifact?.transcript || vapiCall.transcript;

      if (recordingUrl) updates.recording_url = recordingUrl;
      if (stereoUrl) updates.stereo_recording_url = stereoUrl;
      if (transcript) updates.transcript = transcript;

      if (vapiCall.startedAt && vapiCall.endedAt) {
        updates.duration_seconds = Math.round(
          (new Date(vapiCall.endedAt).getTime() - new Date(vapiCall.startedAt).getTime()) / 1000
        );
      }

      await supabaseAdmin.from('voice_calls').update(updates).eq('id', call.id);
      synced++;
    } catch {
      // skip calls that fail to sync
    }
  }

  return NextResponse.json({ synced, total: pendingCalls.length });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { listId, phone, name } = body;
  const assistantId = body.assistantId || process.env.VAPI_ASSISTANT_ID;
  const phoneNumberId = body.phoneNumberId || process.env.VAPI_PHONE_NUMBER_ID;

  if (listId) {
    return dialFromList(listId);
  }

  if (!phone) {
    return NextResponse.json({ error: 'phone number required' }, { status: 400 });
  }
  if (!assistantId || !phoneNumberId) {
    return NextResponse.json({ error: 'VAPI assistant or phone number not configured' }, { status: 500 });
  }

  try {
    const vapiCall = await createOutboundCall({
      assistantId,
      phoneNumberId,
      customer: { number: phone, name },
    });

    const { data: callRecord } = await supabaseAdmin
      .from('voice_calls')
      .insert({
        vapi_call_id: vapiCall.id,
        phone,
        name: name || null,
        assistant_id: assistantId,
        phone_number_id: phoneNumberId,
        status: vapiCall.status || 'queued',
      })
      .select()
      .single();

    return NextResponse.json({ call: callRecord, callStatus: vapiCall.status });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Call failed' }, { status: 500 });
  }
}

async function dialFromList(listId: string) {
  const { data: list } = await supabaseAdmin
    .from('voice_call_lists')
    .select('*')
    .eq('id', listId)
    .single();

  if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404 });
  if (list.status !== 'active') return NextResponse.json({ error: 'List not active' }, { status: 400 });

  const { data: nextContact } = await supabaseAdmin
    .from('voice_call_list_contacts')
    .select('*')
    .eq('list_id', listId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .single();

  if (!nextContact) {
    await supabaseAdmin.from('voice_call_lists').update({ status: 'completed' }).eq('id', listId);
    return NextResponse.json({ error: 'No more contacts to call', listCompleted: true }, { status: 200 });
  }

  await supabaseAdmin
    .from('voice_call_list_contacts')
    .update({ status: 'calling', attempts: nextContact.attempts + 1, last_attempt_at: new Date().toISOString() })
    .eq('id', nextContact.id);

  try {
    const vapiCall = await createOutboundCall({
      assistantId: list.assistant_id,
      phoneNumberId: list.phone_number_id,
      customer: { number: nextContact.phone, name: nextContact.name || undefined },
    });

    const { data: callRecord } = await supabaseAdmin
      .from('voice_calls')
      .insert({
        list_id: listId,
        contact_id: nextContact.id,
        vapi_call_id: vapiCall.id,
        phone: nextContact.phone,
        name: nextContact.name || null,
        assistant_id: list.assistant_id,
        phone_number_id: list.phone_number_id,
        status: vapiCall.status || 'queued',
      })
      .select()
      .single();

    await supabaseAdmin
      .from('voice_call_lists')
      .update({ completed_calls: list.completed_calls + 1 })
      .eq('id', listId);

    return NextResponse.json({ call: callRecord, contact: nextContact, callStatus: vapiCall.status });
  } catch (e) {
    await supabaseAdmin
      .from('voice_call_list_contacts')
      .update({ status: nextContact.attempts + 1 >= nextContact.max_attempts ? 'failed' : 'pending' })
      .eq('id', nextContact.id);

    return NextResponse.json({ error: e instanceof Error ? e.message : 'Call failed' }, { status: 500 });
  }
}
