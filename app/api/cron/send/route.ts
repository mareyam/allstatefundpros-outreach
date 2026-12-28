import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendSms } from '@/lib/sms-provider';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = req.headers.get('x-cron-secret') || req.nextUrl.searchParams.get('secret');
  if (secret !== process.env.CRON_SECRET) {
    console.log('[Cron Send] Unauthorized — invalid or missing secret');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const currentHour = now.getUTCHours();
  const currentMinute = now.getUTCMinutes();
  const currentTimeStr = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;

  console.log(`[Cron Send] Triggered at ${now.toISOString()} (UTC time: ${currentTimeStr})`);

  // Fetch all active campaigns
  const { data: campaigns, error: campErr } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .eq('status', 'active');

  if (campErr) {
    console.log(`[Cron Send] Error fetching campaigns:`, campErr.message);
    return NextResponse.json({ error: campErr.message }, { status: 500 });
  }

  if (!campaigns || campaigns.length === 0) {
    console.log('[Cron Send] No active campaigns found');
    return NextResponse.json({ message: 'No active campaigns', processed: 0 });
  }

  console.log(`[Cron Send] Found ${campaigns.length} active campaign(s)`);

  // Load suppression list once
  const { data: suppressedPhones } = await supabaseAdmin
    .from('sms_suppressions')
    .select('phone');
  const suppressedSet = new Set((suppressedPhones || []).map(s => s.phone));
  console.log(`[Cron Send] Suppression list: ${suppressedSet.size} numbers`);

  const results: Array<{ campaignId: string; name: string; sendType: string; sent: number; failed: number; skipped: number }> = [];

  for (const campaign of campaigns) {
    // Determine which send type based on campaign schedule
    // morning_time and evening_time are stored as "HH:MM" strings
    const morningTime = campaign.morning_time || '09:00';
    const eveningTime = campaign.evening_time || '17:00';

    let sendType: 'morning' | 'evening' | null = null;

    // Check if we're within the morning window (within 30 min of morning_time)
    if (isWithinWindow(currentTimeStr, morningTime, 30)) {
      sendType = 'morning';
    }
    // Check if we're within the evening window (within 30 min of evening_time)
    if (isWithinWindow(currentTimeStr, eveningTime, 30)) {
      sendType = 'evening';
    }

    // Also allow forcing via query param for testing
    const forceSendType = req.nextUrl.searchParams.get('sendType') as 'morning' | 'evening' | null;
    if (forceSendType === 'morning' || forceSendType === 'evening') {
      sendType = forceSendType;
      console.log(`[Cron Send] Forced sendType: ${sendType} (via query param)`);
    }

    if (!sendType) {
      console.log(`[Cron Send] Campaign "${campaign.name}" — not in send window (morning: ${morningTime}, evening: ${eveningTime}, current: ${currentTimeStr})`);
      continue;
    }

    console.log(`[Cron Send] Processing campaign "${campaign.name}" — sendType: ${sendType}`);

    const sentField = sendType === 'morning' ? 'morning_sent' : 'evening_sent';
    const messageTemplate = sendType === 'morning' ? campaign.morning_message : campaign.evening_message;

    let totalSent = 0;
    let totalFailed = 0;
    let totalSkipped = 0;
    let offset = 0;
    const RATE_LIMIT = 5; // 5 SMS per minute
    const RATE_DELAY_MS = 60_000; // wait 60s after every 5 sent
    const batchSize = RATE_LIMIT;
    const limit = campaign.daily_limit || 5000;
    let sentInWindow = 0;

    while (totalSent < limit) {
      console.log(`[Cron Send] Fetching batch — campaign: "${campaign.name}", offset: ${offset}, batchSize: ${batchSize}`);

      let query = supabaseAdmin
        .from('sms_campaign_contacts')
        .select('*')
        .eq('campaign_id', campaign.id)
        .eq('eligible', true)
        .eq(sentField, false)
        .order('created_at', { ascending: true })
        .range(offset, offset + batchSize - 1);

      // Evening sends require morning to be sent first
      if (sendType === 'evening') {
        query = query.eq('morning_sent', true);
      }

      const { data: contacts } = await query;
      if (!contacts || contacts.length === 0) {
        console.log(`[Cron Send] No more eligible contacts for campaign "${campaign.name}"`);
        break;
      }

      console.log(`[Cron Send] Got ${contacts.length} contacts in this batch`);

      for (const contact of contacts) {
        if (totalSent >= limit) break;

        if (suppressedSet.has(contact.phone)) {
          console.log(`[Cron Send] Skipping suppressed: ${contact.phone}`);
          await supabaseAdmin
            .from('sms_campaign_contacts')
            .update({ eligible: false })
            .eq('id', contact.id);
          totalSkipped++;
          continue;
        }

        const personalizedMessage = substituteVariables(messageTemplate, contact);
        const clientRef = `${campaign.id}_${contact.id}_${sendType}`;

        const result = await sendSms({
          from: campaign.sendillo_from_number,
          to: contact.phone,
          body: personalizedMessage,
          clientRef,
        });

        const resultAny = result as unknown as Record<string, unknown>;
        const hasMessageId = !!(result.data?.messageId || resultAny.messageId);
        const status = (result.success || hasMessageId) ? 'sent' : 'failed';
        const providerId = result.data?.messageId || resultAny.messageId || null;

        console.log(`[Cron Send] ${status.toUpperCase()} — ${contact.phone} (provider: ${providerId})`);

        await supabaseAdmin.from('sms_messages').insert({
          campaign_id: campaign.id,
          contact_id: contact.id,
          direction: 'outbound',
          body: personalizedMessage,
          provider_id: providerId,
          status,
          send_type: sendType,
        });

        await supabaseAdmin
          .from('sms_campaign_contacts')
          .update({
            [sentField]: status === 'sent',
            [`${sendType}_sent_at`]: new Date().toISOString(),
            [`${sendType}_provider_id`]: providerId,
            [`${sendType}_status`]: status,
          })
          .eq('id', contact.id);

        if (status === 'sent') {
          totalSent++;
          sentInWindow++;
        } else {
          totalFailed++;
        }

        // Rate limit: pause 60s after every 5 sent
        if (sentInWindow >= RATE_LIMIT) {
          console.log(`[Cron Send] Rate limit reached (${RATE_LIMIT}/min) — pausing 60s`);
          await new Promise(resolve => setTimeout(resolve, RATE_DELAY_MS));
          sentInWindow = 0;
        }
      }

      // Don't increment offset — sent contacts are filtered out by sentField=false,
      // so the next batch is always at offset 0
    }

    console.log(`[Cron Send] Campaign "${campaign.name}" ${sendType} complete — Sent: ${totalSent}, Failed: ${totalFailed}, Skipped: ${totalSkipped}`);
    results.push({
      campaignId: campaign.id,
      name: campaign.name,
      sendType,
      sent: totalSent,
      failed: totalFailed,
      skipped: totalSkipped,
    });
  }

  console.log(`[Cron Send] All campaigns processed — ${results.length} campaign(s) sent`);
  return NextResponse.json({ processed: results.length, results });
}

function isWithinWindow(current: string, target: string, windowMinutes: number): boolean {
  const [ch, cm] = current.split(':').map(Number);
  const [th, tm] = target.replace(/:\d{2}$/, '').split(':').map(Number);
  const currentMins = ch * 60 + cm;
  const targetMins = th * 60 + tm;
  const diff = Math.abs(currentMins - targetMins);
  return diff <= windowMinutes || (1440 - diff) <= windowMinutes;
}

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
