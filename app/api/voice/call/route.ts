import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createOutboundCall } from '@/lib/vapi';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get('list') !== 'true') {
    return NextResponse.json({ error: 'Use ?list=true' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('voice_calls')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { listId, phone, assistantId, phoneNumberId, name } = body;

  if (listId) {
    return dialFromList(listId);
  }

  if (!phone || !assistantId || !phoneNumberId) {
    return NextResponse.json({ error: 'phone, assistantId, and phoneNumberId required' }, { status: 400 });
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
