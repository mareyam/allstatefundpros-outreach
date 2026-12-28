import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { validateAndDedup } from '@/lib/csv-parser';

export async function GET() {
  console.log(`[Campaigns API] GET — Fetching all campaigns`);
  const { data, error } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.log(`[Campaigns API] Error:`, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log(`[Campaigns API] Returned ${data?.length || 0} campaigns`);
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const {
    name, morningMessage, eveningMessage, morningTime, eveningTime,
    dailyLimit, batchSize, batchDelayMs, responseWindowHours, fromNumber,
    csvFilename, rows, phoneColumn, firstNameCol, lastNameCol,
  } = body;

  console.log(`[Campaigns API] POST — Creating campaign: "${name}", contacts: ${rows?.length || 0}`);

  if (!name || !morningMessage || !eveningMessage || !fromNumber) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const validation = validateAndDedup(rows || [], phoneColumn || 'phone', {
    firstName: firstNameCol,
    lastName: lastNameCol,
  });

  const insertData: Record<string, unknown> = {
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
  };
  if (csvFilename) insertData.csv_filename = csvFilename;

  const { data: campaign, error: campError } = await supabaseAdmin
    .from('sms_campaigns')
    .insert(insertData)
    .select()
    .single();

  if (campError) {
    console.log(`[Campaigns API] Campaign insert error:`, campError.message);
    return NextResponse.json({ error: campError.message }, { status: 500 });
  }
  console.log(`[Campaigns API] Campaign created: ${campaign.id}`);

  if (validation.validContacts.length > 0) {
    console.log(`[Campaigns API] Inserting ${validation.validContacts.length} contacts in batches of 500`);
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

  console.log(`[Campaigns API] Campaign "${name}" created with ${validation.validContacts.length} contacts`);
  return NextResponse.json(campaign, { status: 201 });
}
