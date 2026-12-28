import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendSms } from '@/lib/sms-provider';
import type { SendType } from '@/lib/types';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const recent = searchParams.get('recent');

  if (recent) {
    console.log('[SMS Send API] GET — Fetching recent manual messages (limit 20)');
    const { data, error } = await supabaseAdmin
      .from('sms_messages')
      .select('id, phone, body, status, created_at, direction')
      .eq('direction', 'outbound')
      .is('campaign_id', null)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      console.log('[SMS Send API] GET error:', error.message);
      return NextResponse.json({ messages: [] });
    }
    console.log(`[SMS Send API] GET — Returned ${data?.length || 0} recent messages`);
    return NextResponse.json({
      messages: (data || []).map(m => ({
        id: m.id,
        to: m.phone || '',
        body: m.body,
        status: m.status,
        createdAt: m.created_at,
      })),
    });
  }

  return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  // Manual single SMS send
  if (body.manual) {
    const { to, body: messageBody, fromNumber } = body;
    console.log(`[SMS Send API] POST manual — To: ${to}, From: ${fromNumber}`);

    if (!to || !messageBody) {
      return NextResponse.json({ error: 'to and body are required' }, { status: 400 });
    }

    // Normalize: ensure + prefix
    const toNormalized = to.startsWith('+') ? to : `+${to.replace(/\D/g, '')}`;
    console.log(`[SMS Send API] Sending to normalized: ${toNormalized}`);

    const result = await sendSms({
      from: fromNumber,
      to: toNormalized,
      body: messageBody,
    });

    console.log(`[SMS Send API] Sendillo response:`, JSON.stringify(result));

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to send' }, { status: 500 });
    }

    // Log to DB
    console.log('[SMS Send API] Inserting message into sms_messages table');
    await supabaseAdmin.from('sms_messages').insert({
      direction: 'outbound',
      phone: toNormalized,
      body: messageBody,
      provider_id: result.data?.messageId?.toString() || null,
      status: 'sent',
    });

    return NextResponse.json({ success: true, messageId: result.data?.messageId });
  }

  // Campaign batch send
  const { campaignId, sendType } = body as { campaignId: string; sendType: SendType };

  if (!campaignId || !sendType) {
    return NextResponse.json({ error: 'campaignId and sendType required' }, { status: 400 });
  }

  console.log(`[SMS Send API] POST campaign batch — Campaign: ${campaignId}, Type: ${sendType}`);

  const { data: campaign } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .eq('id', campaignId)
    .single();

  if (!campaign || campaign.status !== 'active') {
    console.log(`[SMS Send API] Campaign not active. Status: ${campaign?.status || 'not found'}`);
    return NextResponse.json({ error: 'Campaign not active' }, { status: 400 });
  }

  const sentField = sendType === 'morning' ? 'morning_sent' : 'evening_sent';
  const messageTemplate = sendType === 'morning' ? campaign.morning_message : campaign.evening_message;

  function substituteVariables(template: string, contact: Record<string, unknown>): string {
    let result = template;
    const firstName = String(contact.first_name || '');
    const lastName = String(contact.last_name || '');
    if (firstName) {
      for (const key of ['first_name', 'First', 'first', 'firstName', 'First Name', 'first name', 'FIRST']) {
        result = result.replaceAll(`{${key}}`, firstName);
      }
    }
    if (lastName) {
      for (const key of ['last_name', 'Last', 'last', 'lastName', 'Last Name', 'last name', 'LAST']) {
        result = result.replaceAll(`{${key}}`, lastName);
      }
    }
    const extra = (contact.extra_data || {}) as Record<string, string>;
    for (const [key, val] of Object.entries(extra)) {
      result = result.replaceAll(`{${key}}`, val || '');
    }
    return result;
  }

  console.log('[SMS Send API] Fetching suppression list');
  const { data: suppressedPhones } = await supabaseAdmin
    .from('sms_suppressions')
    .select('phone');
  const suppressedSet = new Set((suppressedPhones || []).map((s) => s.phone));
  console.log(`[SMS Send API] Suppression list: ${suppressedSet.size} numbers`);

  let totalSent = 0;
  let totalFailed = 0;
  const RATE_LIMIT = 5;
  const RATE_DELAY_MS = 60_000;
  const batchSize = RATE_LIMIT;
  const limit = campaign.daily_limit || 5000;
  let sentInWindow = 0;

  while (totalSent < limit) {
    console.log(`[SMS Send API] Fetching batch — batchSize: ${batchSize}`);
    let query = supabaseAdmin
      .from('sms_campaign_contacts')
      .select('*')
      .eq('campaign_id', campaignId)
      .eq('eligible', true)
      .eq(sentField, false)
      .order('created_at', { ascending: true })
      .range(0, batchSize - 1);

    if (sendType === 'evening') {
      query = query.eq('morning_sent', true);
    }

    const { data: contacts } = await query;
    if (!contacts || contacts.length === 0) {
      console.log('[SMS Send API] No more contacts to send');
      break;
    }
    console.log(`[SMS Send API] Got ${contacts.length} contacts in this batch`);

    for (const contact of contacts) {
      if (totalSent >= limit) break;
      if (suppressedSet.has(contact.phone)) {
        console.log(`[SMS Send API] Skipping suppressed: ${contact.phone}`);
        await supabaseAdmin
          .from('sms_campaign_contacts')
          .update({ eligible: false })
          .eq('id', contact.id);
        continue;
      }

      const personalizedMessage = substituteVariables(messageTemplate, contact);
      const clientRef = `${campaignId}_${contact.id}_${sendType}`;
      const result = await sendSms({
        from: campaign.sendillo_from_number,
        to: contact.phone,
        body: personalizedMessage,
        clientRef,
      });

      const status = result.success ? 'sent' : 'failed';
      const providerId = result.data?.messageId || null;
      console.log(`[SMS Send API] ${status.toUpperCase()} — ${contact.phone} (provider: ${providerId})`);

      await supabaseAdmin.from('sms_messages').insert({
        campaign_id: campaignId,
        contact_id: contact.id,
        direction: 'outbound',
        body: personalizedMessage,
        provider_id: providerId,
        status,
        send_type: sendType,
      });

      const updateFields: Record<string, unknown> = {
        [sentField]: status === 'sent',
        [`${sendType}_sent_at`]: new Date().toISOString(),
        [`${sendType}_provider_id`]: providerId,
        [`${sendType}_status`]: status,
      };

      await supabaseAdmin
        .from('sms_campaign_contacts')
        .update(updateFields)
        .eq('id', contact.id);

      if (status === 'sent') {
        totalSent++;
        sentInWindow++;
      } else {
        totalFailed++;
      }

      if (sentInWindow >= RATE_LIMIT) {
        console.log(`[SMS Send API] Rate limit reached (${RATE_LIMIT}/min) — pausing 60s`);
        await new Promise(resolve => setTimeout(resolve, RATE_DELAY_MS));
        sentInWindow = 0;
      }
    }

    // Don't increment offset — sent contacts are filtered out by sentField=false,
    // so the next batch is always at offset 0
  }

  console.log(`[SMS Send API] Campaign batch complete — Sent: ${totalSent}, Failed: ${totalFailed}`);
  return NextResponse.json({ totalSent, totalFailed });
}
