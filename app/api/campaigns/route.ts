import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { validateAndDedup } from '@/lib/csv-parser';

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const {
    name, morningMessage, eveningMessage, morningTime, eveningTime,
    dailyLimit, batchSize, batchDelayMs, responseWindowHours, fromNumber,
    rows, phoneColumn, firstNameCol, lastNameCol,
  } = body;

  if (!name || !morningMessage || !eveningMessage || !fromNumber) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const validation = validateAndDedup(rows || [], phoneColumn || 'phone', {
    firstName: firstNameCol,
    lastName: lastNameCol,
  });

  const { data: campaign, error: campError } = await supabaseAdmin
    .from('sms_campaigns')
    .insert({
      name,
      morning_message: morningMessage,
      evening_message: eveningMessage,
      morning_time: morningTime || '09:00',
      evening_time: eveningTime || '17:00',
      daily_limit: dailyLimit || 5000,
      batch_size: batchSize || 100,
      batch_delay_ms: batchDelayMs || 1000,
      response_window_hours: responseWindowHours || 48,
      sendillo_from_number: fromNumber,
      total_uploaded: rows?.length || 0,
      total_eligible: validation.totalValid,
    })
    .select()
    .single();

  if (campError) return NextResponse.json({ error: campError.message }, { status: 500 });

  if (validation.validContacts.length > 0) {
    const BATCH = 500;
    for (let i = 0; i < validation.validContacts.length; i += BATCH) {
      const batch = validation.validContacts.slice(i, i + BATCH).map((c) => ({
        campaign_id: campaign.id,
        phone: c.phone,
        first_name: c.firstName,
        last_name: c.lastName,
        extra_data: c.extraData,
      }));

      const { error: insertErr } = await supabaseAdmin
        .from('sms_campaign_contacts')
        .insert(batch);

      if (insertErr) {
        return NextResponse.json({ error: `Failed inserting contacts: ${insertErr.message}` }, { status: 500 });
      }
    }
  }

  return NextResponse.json(campaign, { status: 201 });
}
