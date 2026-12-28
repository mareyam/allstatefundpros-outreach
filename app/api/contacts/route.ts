import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type');
  const search = searchParams.get('search') || '';
  const tab = searchParams.get('tab') || 'campaign';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = 25;
  const offset = (page - 1) * limit;

  console.log(`[Contacts API] GET — tab: ${tab}, page: ${page}, offset: ${offset}, limit: ${limit}, search: "${search}"`);

  if (type === 'suppressions') {
    console.log(`[Contacts API] Querying sms_suppressions — RANGE ${offset} to ${offset + limit - 1}`);
    const { data, error, count } = await supabaseAdmin
      .from('sms_suppressions')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.log(`[Contacts API] Suppressions error:`, error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    console.log(`[Contacts API] Returned ${data?.length || 0} suppressions (total: ${count})`);
    return NextResponse.json({ data, total: count || 0, page, totalPages: Math.ceil((count || 0) / limit) });
  }

  if (tab === 'qualified') {
    console.log(`[Contacts API] Querying qualified_contacts — RANGE ${offset} to ${offset + limit - 1}`);
    let query = supabaseAdmin
      .from('qualified_contacts')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (search) {
      query = query.or(`phone.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%`);
    }

    const { data, error, count } = await query;
    if (error) {
      console.log(`[Contacts API] Qualified error:`, error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    console.log(`[Contacts API] Returned ${data?.length || 0} qualified contacts (total: ${count})`);
    return NextResponse.json({ data, total: count || 0, page, totalPages: Math.ceil((count || 0) / limit) });
  }

  // Default: campaign contacts with campaign info
  console.log(`[Contacts API] Querying sms_campaign_contacts + sms_campaigns — RANGE ${offset} to ${offset + limit - 1}`);
  let query = supabaseAdmin
    .from('sms_campaign_contacts')
    .select(`
      id, phone, first_name, last_name, extra_data,
      morning_sent, morning_status, evening_sent, evening_status,
      reply_status, created_at, campaign_id,
      sms_campaigns!inner(name, csv_filename, status)
    `, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.or(`phone.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    console.log(`[Contacts API] Primary query error:`, error.message);
    if (error.message.includes('csv_filename')) {
      console.log(`[Contacts API] Falling back to query without csv_filename`);
      let fallback = supabaseAdmin
        .from('sms_campaign_contacts')
        .select(`
          id, phone, first_name, last_name, extra_data,
          morning_sent, morning_status, evening_sent, evening_status,
          reply_status, created_at, campaign_id,
          sms_campaigns!inner(name, status)
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (search) {
        fallback = fallback.or(`phone.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%`);
      }

      const { data: fbData, error: fbErr, count: fbCount } = await fallback;
      if (fbErr) return NextResponse.json({ error: fbErr.message }, { status: 500 });
      console.log(`[Contacts API] Fallback returned ${fbData?.length || 0} contacts (total: ${fbCount})`);
      return NextResponse.json({ data: fbData, total: fbCount || 0, page, totalPages: Math.ceil((fbCount || 0) / limit) });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  console.log(`[Contacts API] Returned ${data?.length || 0} campaign contacts (total: ${count}) — page ${page} of ${Math.ceil((count || 0) / limit)}`);
  return NextResponse.json({ data, total: count || 0, page, totalPages: Math.ceil((count || 0) / limit) });
}
