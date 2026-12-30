import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { makeOutboundCall, endCall, removeParticipantFromConference } from '@/lib/twilio';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    switch (action) {
      case 'start':
        return handleStart(body);
      case 'next':
        return handleNext(body);
      case 'hangup':
        return handleHangup(body);
      case 'stop':
        return handleStop(body);
      case 'disposition':
        return handleDisposition(body);
      case 'manual':
        return handleManual(body);
      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function handleStart(body: { listId: string }) {
  const { listId } = body;
  if (!listId) {
    return NextResponse.json({ error: 'listId is required' }, { status: 400 });
  }

  const sessionId = `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Get the first pending contact
  const { data: contact, error } = await supabase
    .from('voice_call_list_contacts')
    .select('*')
    .eq('list_id', listId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .single();

  if (error || !contact) {
    return NextResponse.json({ error: 'No pending contacts in this list' }, { status: 400 });
  }

  // Mark contact as calling
  await supabase
    .from('voice_call_list_contacts')
    .update({ status: 'calling', last_attempt_at: new Date().toISOString() })
    .eq('id', contact.id);

  // Make the outbound call
  let call;
  try {
    call = await makeOutboundCall({
      to: contact.phone,
      sessionId,
      contactId: contact.id,
    });
  } catch (err) {
    // Reset contact back to pending so it can be retried
    await supabase
      .from('voice_call_list_contacts')
      .update({ status: 'pending' })
      .eq('id', contact.id);
    const msg = err instanceof Error ? err.message : 'Twilio call failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  // Insert call record (reusing voice_calls table, storing twilio SID in vapi_call_id column)
  const { data: callRecord } = await supabase
    .from('voice_calls')
    .insert({
      list_id: listId,
      contact_id: contact.id,
      vapi_call_id: call.sid,
      phone: contact.phone,
      name: contact.name,
      assistant_id: 'twilio-power-dialer',
      phone_number_id: process.env.TWILIO_PHONE_NUMBER || '',
      status: 'queued',
    })
    .select()
    .single();

  return NextResponse.json({
    sessionId,
    callSid: call.sid,
    contact: { id: contact.id, phone: contact.phone, name: contact.name },
    callRecord,
  });
}

async function handleNext(body: { listId: string; sessionId: string }) {
  const { listId, sessionId } = body;
  if (!listId || !sessionId) {
    return NextResponse.json({ error: 'listId and sessionId are required' }, { status: 400 });
  }

  // Get the next pending contact
  const { data: contact, error } = await supabase
    .from('voice_call_list_contacts')
    .select('*')
    .eq('list_id', listId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .single();

  if (error || !contact) {
    return NextResponse.json({ done: true, message: 'No more pending contacts' });
  }

  // Mark contact as calling
  await supabase
    .from('voice_call_list_contacts')
    .update({ status: 'calling', last_attempt_at: new Date().toISOString() })
    .eq('id', contact.id);

  // Make the outbound call
  let call;
  try {
    call = await makeOutboundCall({
      to: contact.phone,
      sessionId,
      contactId: contact.id,
    });
  } catch (err) {
    await supabase
      .from('voice_call_list_contacts')
      .update({ status: 'pending' })
      .eq('id', contact.id);
    const msg = err instanceof Error ? err.message : 'Twilio call failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  // Insert call record
  const { data: callRecord } = await supabase
    .from('voice_calls')
    .insert({
      list_id: listId,
      contact_id: contact.id,
      vapi_call_id: call.sid,
      phone: contact.phone,
      name: contact.name,
      assistant_id: 'twilio-power-dialer',
      phone_number_id: process.env.TWILIO_PHONE_NUMBER || '',
      status: 'queued',
    })
    .select()
    .single();

  return NextResponse.json({
    callSid: call.sid,
    contact: { id: contact.id, phone: contact.phone, name: contact.name },
    callRecord,
  });
}

async function handleHangup(body: { callSid: string; sessionId: string }) {
  const { callSid, sessionId } = body;
  if (!callSid) {
    return NextResponse.json({ error: 'callSid is required' }, { status: 400 });
  }

  try {
    // Remove the lead from the conference (not the agent)
    await removeParticipantFromConference(sessionId, callSid);
  } catch {
    // If conference removal fails, end the call directly
    try {
      await endCall(callSid);
    } catch {
      // Call may already be ended
    }
  }

  return NextResponse.json({ success: true });
}

async function handleStop(body: { sessionId: string; callSid?: string }) {
  const { callSid } = body;

  // End current call if one is active
  if (callSid) {
    try {
      await endCall(callSid);
    } catch {
      // Call may already be ended
    }
  }

  return NextResponse.json({ success: true });
}

async function handleDisposition(body: {
  callId: string;
  contactId: string;
  outcome: string;
  notes?: string;
}) {
  const { callId, contactId, outcome, notes } = body;

  // Update the call record
  if (callId) {
    await supabase
      .from('voice_calls')
      .update({
        outcome,
        transcript: notes || null,
        status: 'ended',
        ended_at: new Date().toISOString(),
      })
      .eq('id', callId);
  }

  // Update contact status
  if (contactId) {
    await supabase
      .from('voice_call_list_contacts')
      .update({ status: 'completed' })
      .eq('id', contactId);
  }

  return NextResponse.json({ success: true });
}

async function handleManual(body: { phone: string; name?: string }) {
  const { phone, name } = body;
  if (!phone) {
    return NextResponse.json({ error: 'phone is required' }, { status: 400 });
  }

  const sessionId = `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let call;
  try {
    call = await makeOutboundCall({
      to: phone,
      sessionId,
      contactId: 'manual',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Twilio call failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  const { data: callRecord } = await supabase
    .from('voice_calls')
    .insert({
      vapi_call_id: call.sid,
      phone,
      name: name || null,
      assistant_id: 'twilio-manual-dial',
      phone_number_id: process.env.TWILIO_PHONE_NUMBER || '',
      status: 'queued',
    })
    .select()
    .single();

  return NextResponse.json({
    sessionId,
    callSid: call.sid,
    callRecord,
  });
}
