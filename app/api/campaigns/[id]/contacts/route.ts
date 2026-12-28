import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);

  if (searchParams.get('stats') === 'true') {
    const { data: contacts } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('morning_status, evening_status, reply_status')
      .eq('campaign_id', id);

    const c = contacts || [];
    return NextResponse.json({
      total_sent: c.filter((r) => r.morning_status === 'sent' || r.morning_status === 'delivered').length +
                  c.filter((r) => r.evening_status === 'sent' || r.evening_status === 'delivered').length,
      delivered: c.filter((r) => r.morning_status === 'delivered').length +
                 c.filter((r) => r.evening_status === 'delivered').length,
      failed: c.filter((r) => r.morning_status === 'failed').length +
              c.filter((r) => r.evening_status === 'failed').length,
      replies: c.filter((r) => r.reply_status !== 'none').length,
      interested: c.filter((r) => r.reply_status === 'interested').length,
      not_interested: c.filter((r) => r.reply_status === 'not_interested').length,
      opted_out: c.filter((r) => r.reply_status === 'stop').length,
    });
  }

  const { data, error } = await supabaseAdmin
    .from('sms_campaign_contacts')
    .select('*')
    .eq('campaign_id', id)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
