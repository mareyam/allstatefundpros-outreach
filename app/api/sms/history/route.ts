import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get('from') || new Date().toISOString().split('T')[0];
  const to = searchParams.get('to') || new Date().toISOString().split('T')[0];
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = 25;
  const offset = (page - 1) * limit;

  console.log(`[SMS History] GET — from: ${from}, to: ${to}, page: ${page}`);

  // Fetch Sendillo analytics
  let analytics = null;
  try {
    const res = await fetch(
      `https://www.sendillo.com/api/v1/analytics/workspaces?from=${from}&to=${to}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.SENDILLO_API_KEY}`,
        },
      }
    );
    if (res.ok) {
      const json = await res.json();
      const loc = json.data?.locations?.[0];
      if (loc) {
        const totalOut = loc.totalOutbound || 0;
        const delivered = loc.delivered || 0;
        analytics = {
          totalOutbound: totalOut,
          delivered,
          failed: loc.failed || 0,
          pendingDlr: loc.pendingDlr || 0,
          inbound: loc.inbound || 0,
          totalSegments: loc.totalSegments || 0,
          deliveryRate: totalOut > 0 ? Math.round((delivered / totalOut) * 100) : 0,
        };
      }
    }
    console.log(`[SMS History] Sendillo analytics fetched`);
  } catch (e) {
    console.log(`[SMS History] Sendillo analytics error:`, e);
  }

  // Fetch messages from DB with date filter
  const fromDate = `${from}T00:00:00.000Z`;
  const toDate = `${to}T23:59:59.999Z`;

  const { data: messages, count, error } = await supabaseAdmin
    .from('sms_messages')
    .select(`
      id, phone, body, status, send_type, provider_id, created_at, direction,
      campaign_id, contact_id
    `, { count: 'exact' })
    .eq('direction', 'outbound')
    .gte('created_at', fromDate)
    .lte('created_at', toDate)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    console.log(`[SMS History] DB error:`, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Enrich with contact names
  const contactIds = (messages || []).map(m => m.contact_id).filter(Boolean);
  let contactMap: Record<string, { first_name: string; last_name: string; phone: string }> = {};
  if (contactIds.length > 0) {
    const { data: contacts } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('id, first_name, last_name, phone')
      .in('id', contactIds);
    for (const c of (contacts || [])) {
      contactMap[c.id] = c;
    }
  }

  // Campaign breakdown
  const campaignIds = [...new Set((messages || []).map(m => m.campaign_id).filter(Boolean))];
  let campaignMap: Record<string, string> = {};
  if (campaignIds.length > 0) {
    const { data: campaigns } = await supabaseAdmin
      .from('sms_campaigns')
      .select('id, name')
      .in('id', campaignIds);
    for (const c of (campaigns || [])) {
      campaignMap[c.id] = c.name;
    }
  }

  // Build campaign stats from DB messages in this range
  const { data: allMsgsForStats } = await supabaseAdmin
    .from('sms_messages')
    .select('campaign_id, status')
    .eq('direction', 'outbound')
    .gte('created_at', fromDate)
    .lte('created_at', toDate);

  const campaignStats: Record<string, { name: string; sent: number; failed: number }> = {};
  for (const m of (allMsgsForStats || [])) {
    const cId = m.campaign_id || 'manual';
    if (!campaignStats[cId]) {
      campaignStats[cId] = { name: m.campaign_id ? (campaignMap[m.campaign_id] || 'Unknown') : 'Manual', sent: 0, failed: 0 };
    }
    if (m.status === 'sent') campaignStats[cId].sent++;
    else campaignStats[cId].failed++;
  }

  const enrichedMessages = (messages || []).map(m => {
    const contact = m.contact_id ? contactMap[m.contact_id] : null;
    return {
      id: m.id,
      phone: contact?.phone || m.phone || '—',
      name: contact ? [contact.first_name, contact.last_name].filter(Boolean).join(' ') : null,
      body: m.body,
      status: m.status,
      sendType: m.send_type || 'manual',
      campaignName: m.campaign_id ? (campaignMap[m.campaign_id] || '—') : 'Manual',
      providerId: m.provider_id,
      createdAt: m.created_at,
    };
  });

  console.log(`[SMS History] Returning ${enrichedMessages.length} messages (total: ${count})`);

  return NextResponse.json({
    analytics,
    messages: enrichedMessages,
    campaignBreakdown: Object.values(campaignStats),
    total: count || 0,
    page,
    totalPages: Math.ceil((count || 0) / limit),
  });
}
