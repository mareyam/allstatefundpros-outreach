import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { classifyReply } from '@/lib/sms-provider';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  // Manual test: /api/sms/webhook?test=true&from=+1234567890&body=YES
  if (searchParams.get('test') === 'true') {
    const from = searchParams.get('from');
    const body = searchParams.get('body');
    if (!from || !body) {
      return NextResponse.json({ error: 'Provide from and body params' }, { status: 400 });
    }
    return handleInbound({ type: 'Inbound', from, body, messageId: `test-${Date.now()}` });
  }

  if (searchParams.get('list') !== 'true') {
    return NextResponse.json({ status: 'webhook active' });
  }

  const classification = searchParams.get('classification');
  let query = supabaseAdmin.from('sms_replies').select('*').order('created_at', { ascending: false }).limit(100);
  if (classification && classification !== 'all') {
    query = query.eq('classification', classification);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const payload = await req.json();
  const eventType = payload.type || payload.event || payload.eventType;

  if (eventType === 'Inbound' || eventType === 'inbound') {
    return handleInbound(payload);
  }

  if (['Sent', 'Delivered', 'Failed', 'sent', 'delivered', 'failed'].includes(eventType)) {
    return handleDeliveryEvent(payload);
  }

  await supabaseAdmin.from('sms_delivery_events').insert({
    provider_id: payload.messageId || payload.id,
    event_type: eventType || 'unknown',
    raw_payload: payload,
  });

  return NextResponse.json({ received: true });
}

async function handleInbound(payload: Record<string, unknown>) {
  const phone = (payload.from as string) || '';
  const body = (payload.body as string) || (payload.text as string) || '';
  const providerId = (payload.messageId as string) || (payload.id as string) || '';

  if (!phone || !body) {
    return NextResponse.json({ error: 'Missing from or body' }, { status: 400 });
  }

  const existing = providerId
    ? await supabaseAdmin.from('sms_replies').select('id').eq('provider_id', providerId).single()
    : null;
  if (existing?.data) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  const { classification, classifiedBy } = classifyReply(body);

  const { data: contact } = await supabaseAdmin
    .from('sms_campaign_contacts')
    .select('id, campaign_id')
    .eq('phone', phone)
    .eq('eligible', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  await supabaseAdmin.from('sms_replies').insert({
    campaign_id: contact?.campaign_id || null,
    contact_id: contact?.id || null,
    phone,
    body,
    classification,
    classified_by: classifiedBy,
    provider_id: providerId || null,
  });

  await supabaseAdmin.from('sms_messages').insert({
    campaign_id: contact?.campaign_id || null,
    contact_id: contact?.id || null,
    direction: 'inbound',
    body,
    provider_id: providerId || null,
    status: 'delivered',
  });

  if (contact) {
    await supabaseAdmin
      .from('sms_campaign_contacts')
      .update({ reply_status: classification, eligible: classification !== 'stop' })
      .eq('id', contact.id);
  }

  if (classification === 'stop') {
    await supabaseAdmin.from('sms_suppressions').upsert(
      { phone, reason: 'stop', source_campaign_id: contact?.campaign_id || null },
      { onConflict: 'phone' }
    );
  }

  if (classification === 'interested' && contact) {
    const { data: contactData } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('*')
      .eq('id', contact.id)
      .single();

    if (contactData) {
      await supabaseAdmin.from('qualified_contacts').insert({
        phone: contactData.phone,
        first_name: contactData.first_name,
        last_name: contactData.last_name,
        reply_body: body,
        reply_date: new Date().toISOString(),
        source_campaign_id: contact.campaign_id,
        extra_data: contactData.extra_data,
      });
    }
  }

  return NextResponse.json({ received: true, classification });
}

async function handleDeliveryEvent(payload: Record<string, unknown>) {
  const providerId = (payload.messageId as string) || (payload.id as string) || '';
  const eventType = ((payload.type as string) || (payload.event as string) || '').toLowerCase();

  await supabaseAdmin.from('sms_delivery_events').insert({
    provider_id: providerId,
    event_type: eventType,
    raw_payload: payload,
  });

  if (providerId) {
    await supabaseAdmin
      .from('sms_messages')
      .update({ status: eventType })
      .eq('provider_id', providerId);

    const { data: msg } = await supabaseAdmin
      .from('sms_messages')
      .select('contact_id, send_type')
      .eq('provider_id', providerId)
      .single();

    if (msg?.contact_id && msg.send_type) {
      const statusField = msg.send_type === 'morning' ? 'morning_status' : 'evening_status';
      await supabaseAdmin
        .from('sms_campaign_contacts')
        .update({ [statusField]: eventType })
        .eq('id', msg.contact_id);
    }
  }

  return NextResponse.json({ received: true });
}
