import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendSms } from '@/lib/sms-provider';
import type { SendType } from '@/lib/types';

export async function POST(req: NextRequest) {
  const { campaignId, sendType } = await req.json() as { campaignId: string; sendType: SendType };

  if (!campaignId || !sendType) {
    return NextResponse.json({ error: 'campaignId and sendType required' }, { status: 400 });
  }

  const { data: campaign } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .eq('id', campaignId)
    .single();

  if (!campaign || campaign.status !== 'active') {
    return NextResponse.json({ error: 'Campaign not active' }, { status: 400 });
  }

  const sentField = sendType === 'morning' ? 'morning_sent' : 'evening_sent';
  const message = sendType === 'morning' ? campaign.morning_message : campaign.evening_message;

  const { data: suppressedPhones } = await supabaseAdmin
    .from('sms_suppressions')
    .select('phone');
  const suppressedSet = new Set((suppressedPhones || []).map((s) => s.phone));

  let totalSent = 0;
  let totalFailed = 0;
  let offset = 0;
  const batchSize = campaign.batch_size || 100;
  const limit = campaign.daily_limit || 5000;

  while (totalSent < limit) {
    let query = supabaseAdmin
      .from('sms_campaign_contacts')
      .select('*')
      .eq('campaign_id', campaignId)
      .eq('eligible', true)
      .eq(sentField, false)
      .order('created_at', { ascending: true })
      .range(offset, offset + batchSize - 1);

    if (sendType === 'evening') {
      query = query.eq('morning_sent', true);
    }

    const { data: contacts } = await query;
    if (!contacts || contacts.length === 0) break;

    for (const contact of contacts) {
      if (totalSent >= limit) break;
      if (suppressedSet.has(contact.phone)) {
        await supabaseAdmin
          .from('sms_campaign_contacts')
          .update({ eligible: false })
          .eq('id', contact.id);
        continue;
      }

      const clientRef = `${campaignId}_${contact.id}_${sendType}`;
      const result = await sendSms({
        from: campaign.sendillo_from_number,
        to: contact.phone,
        body: message,
        clientRef,
      });

      const status = result.success ? 'sent' : 'failed';
      const providerId = result.data?.messageId || null;

      await supabaseAdmin.from('sms_messages').insert({
        campaign_id: campaignId,
        contact_id: contact.id,
        direction: 'outbound',
        body: message,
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

      if (status === 'sent') totalSent++;
      else totalFailed++;
    }

    offset += batchSize;

    if (campaign.batch_delay_ms > 0) {
      await new Promise((resolve) => setTimeout(resolve, campaign.batch_delay_ms));
    }
  }

  return NextResponse.json({ totalSent, totalFailed });
}
