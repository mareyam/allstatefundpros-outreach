import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const SPREADSHEET_ID = '1InHcf5N5SBvcrslIhWmEyvz3OeprUx6nFxbhVf-hMDk';

export async function GET() {
  // Preview: show contacts eligible for cleanup (both SMS sent > 24 hours ago)
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  console.log(`[Cleanup API] GET — Previewing eligible contacts (cutoff: ${cutoff})`);

  const { data, error, count } = await supabaseAdmin
    .from('sms_campaign_contacts')
    .select(`
      id, phone, first_name, last_name, extra_data,
      morning_sent, morning_sent_at, morning_status,
      evening_sent, evening_sent_at, evening_status,
      reply_status, created_at, campaign_id,
      sms_campaigns!inner(name, csv_filename)
    `, { count: 'exact' })
    .eq('morning_sent', true)
    .eq('evening_sent', true)
    .lt('evening_sent_at', cutoff);

  if (error) {
    console.log(`[Cleanup API] Error:`, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log(`[Cleanup API] Found ${count || 0} contacts eligible for cleanup`);

  return NextResponse.json({
    eligible: count || 0,
    contacts: data || [],
    cutoff,
  });
}

export async function POST(req: NextRequest) {
  const { confirm } = await req.json();
  console.log(`[Cleanup API] POST — Cleanup requested (confirm: ${confirm})`);
  if (!confirm) return NextResponse.json({ error: 'Confirmation required' }, { status: 400 });

  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // Find eligible contacts (both SMS sent > 24 hours ago)
  const { data: contacts, error: findErr } = await supabaseAdmin
    .from('sms_campaign_contacts')
    .select(`
      id, phone, first_name, last_name, extra_data,
      morning_sent_at, morning_status,
      evening_sent_at, evening_status,
      reply_status, created_at, campaign_id,
      sms_campaigns!inner(name, csv_filename)
    `)
    .eq('morning_sent', true)
    .eq('evening_sent', true)
    .lt('evening_sent_at', cutoff);

  if (findErr) return NextResponse.json({ error: findErr.message }, { status: 500 });
  if (!contacts || contacts.length === 0) {
    console.log(`[Cleanup API] No contacts eligible for cleanup`);
    return NextResponse.json({ cleaned: 0, message: 'No contacts eligible for cleanup' });
  }
  console.log(`[Cleanup API] Found ${contacts.length} contacts to clean, deleting in batches of 100`);

  // Format rows for Google Sheet backup
  const rows = contacts.map(c => {
    const campaign = c.sms_campaigns as unknown as { name: string; csv_filename: string | null };
    return [
      c.phone,
      c.first_name || '',
      c.last_name || '',
      c.extra_data?.Company || c.extra_data?.company || '',
      c.extra_data?.Email || c.extra_data?.email || '',
      campaign?.name || '',
      campaign?.csv_filename || '',
      c.morning_status,
      c.evening_status,
      c.reply_status,
      c.morning_sent_at || '',
      c.evening_sent_at || '',
      c.created_at,
      new Date().toISOString(),
    ];
  });

  // Delete from database (NEVER touches sms_suppressions)
  const contactIds = contacts.map(c => c.id);
  const BATCH = 100;
  let totalDeleted = 0;
  for (let i = 0; i < contactIds.length; i += BATCH) {
    const batch = contactIds.slice(i, i + BATCH);
    const { error: delErr } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .delete()
      .in('id', batch);
    if (delErr) {
      return NextResponse.json({
        error: `Deleted ${totalDeleted} but failed on batch: ${delErr.message}`,
        rows,
        spreadsheetId: SPREADSHEET_ID,
      }, { status: 500 });
    }
    totalDeleted += batch.length;
    console.log(`[Cleanup API] Deleted batch ${Math.floor(i / BATCH) + 1} — ${totalDeleted} deleted so far`);
  }

  console.log(`[Cleanup API] Cleanup complete — ${totalDeleted} contacts cleaned`);
  return NextResponse.json({
    cleaned: totalDeleted,
    rows,
    spreadsheetId: SPREADSHEET_ID,
    message: `Cleaned ${totalDeleted} contacts. Use the rows data to backup to Google Sheets.`,
  });
}
