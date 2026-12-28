import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const phone = searchParams.get('phone');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = 25;
  const offset = (page - 1) * limit;

  console.log(`[Conversations API] GET — phone: ${phone || 'none'}, page: ${page}, offset: ${offset}, limit: ${limit}`);

  // If phone is provided, return the full conversation thread for that phone
  if (phone) {
    console.log(`[Conversations API] Fetching thread for phone: ${phone}`);

    const { data: contacts } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('id, first_name, last_name, campaign_id, extra_data')
      .eq('phone', phone);

    const contactIds = (contacts || []).map(c => c.id);
    const contactInfo = contacts?.[0] || null;

    let outbound: Array<{ id: string; body: string; direction: string; status: string; send_type: string; created_at: string }> = [];

    // Get campaign messages by contact_id
    if (contactIds.length > 0) {
      const { data } = await supabaseAdmin
        .from('sms_messages')
        .select('id, body, direction, status, send_type, created_at')
        .in('contact_id', contactIds)
        .eq('direction', 'outbound')
        .order('created_at', { ascending: true });
      outbound = data || [];
    }

    // Get manual messages by phone column
    const { data: manualMsgs } = await supabaseAdmin
      .from('sms_messages')
      .select('id, body, direction, status, send_type, created_at')
      .eq('phone', phone)
      .is('campaign_id', null)
      .eq('direction', 'outbound')
      .order('created_at', { ascending: true });

    // Merge and deduplicate by id
    const allOutbound = [...outbound];
    const existingIds = new Set(outbound.map(m => m.id));
    for (const m of (manualMsgs || [])) {
      if (!existingIds.has(m.id)) allOutbound.push(m);
    }
    outbound = allOutbound;

    const { data: repliesData } = await supabaseAdmin
      .from('sms_replies')
      .select('id, body, classification, created_at, campaign_id')
      .eq('phone', phone)
      .order('created_at', { ascending: true })
      .limit(200);
    const inbound = repliesData || [];

    // Merge into a single thread sorted by time
    const thread = [
      ...outbound.map(m => ({
        id: m.id,
        type: 'outbound' as const,
        body: m.body,
        status: m.status,
        sendType: m.send_type,
        createdAt: m.created_at,
      })),
      ...inbound.map(r => ({
        id: r.id,
        type: 'inbound' as const,
        body: r.body,
        status: r.classification,
        sendType: null,
        createdAt: r.created_at,
      })),
    ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    console.log(`[Conversations API] Thread for ${phone}: ${outbound.length} outbound, ${inbound.length} inbound, ${thread.length} total messages`);
    return NextResponse.json({
      phone,
      contact: contactInfo,
      thread,
    });
  }

  // List all conversations grouped by phone (campaign contacts + manual messages)
  console.log(`[Conversations API] Listing conversations — RANGE ${offset} to ${offset + limit - 1}`);

  // Get campaign contacts that have been sent messages
  const { data: msgContacts, error: mcErr } = await supabaseAdmin
    .from('sms_campaign_contacts')
    .select(`
      id, phone, first_name, last_name, extra_data, campaign_id, created_at,
      sms_campaigns!inner(name)
    `)
    .or('morning_sent.eq.true,evening_sent.eq.true')
    .order('created_at', { ascending: false });

  if (mcErr) {
    console.log(`[Conversations API] Error:`, mcErr.message);
    return NextResponse.json({ error: mcErr.message }, { status: 500 });
  }

  // Get manual messages (no campaign_id, with phone)
  const { data: manualMsgs } = await supabaseAdmin
    .from('sms_messages')
    .select('phone, body, created_at')
    .is('campaign_id', null)
    .not('phone', 'is', null)
    .eq('direction', 'outbound')
    .order('created_at', { ascending: false });

  // Build a map of unique phones from campaign contacts
  const phoneMap = new Map<string, typeof conversations[number]>();
  type ConvItem = {
    id: string;
    phone: string;
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    campaignName: string;
    lastMessage: string;
    lastDate: string;
    hasReply: boolean;
    replyClassification: string | null;
  };
  const conversations: ConvItem[] = [];

  for (const contact of (msgContacts || [])) {
    if (!phoneMap.has(contact.phone)) {
      const item: ConvItem = {
        id: contact.id,
        phone: contact.phone,
        firstName: contact.first_name,
        lastName: contact.last_name,
        company: contact.extra_data?.Company || contact.extra_data?.company || null,
        campaignName: (contact.sms_campaigns as unknown as { name: string })?.name || '',
        lastMessage: '',
        lastDate: contact.created_at,
        hasReply: false,
        replyClassification: null,
      };
      phoneMap.set(contact.phone, item);
      conversations.push(item);
    }
  }

  // Add manual message phones not already in the list
  for (const msg of (manualMsgs || [])) {
    if (msg.phone && !phoneMap.has(msg.phone)) {
      const item: ConvItem = {
        id: `manual-${msg.phone}`,
        phone: msg.phone,
        firstName: null,
        lastName: null,
        company: null,
        campaignName: 'Manual',
        lastMessage: (msg.body || '').substring(0, 80),
        lastDate: msg.created_at,
        hasReply: false,
        replyClassification: null,
      };
      phoneMap.set(msg.phone, item);
      conversations.push(item);
    }
  }

  // Add inbound-only phones (people who texted us but aren't in a campaign or manual outbound)
  const { data: inboundOnly } = await supabaseAdmin
    .from('sms_replies')
    .select('phone, body, created_at, classification')
    .order('created_at', { ascending: false });

  for (const reply of (inboundOnly || [])) {
    if (reply.phone && !phoneMap.has(reply.phone)) {
      const item: ConvItem = {
        id: `inbound-${reply.phone}`,
        phone: reply.phone,
        firstName: null,
        lastName: null,
        company: null,
        campaignName: 'Inbound',
        lastMessage: (reply.body || '').substring(0, 80),
        lastDate: reply.created_at,
        hasReply: true,
        replyClassification: reply.classification,
      };
      phoneMap.set(reply.phone, item);
      conversations.push(item);
    }
  }

  // Batch-fetch last messages and replies instead of N+1 per-conversation queries
  const allPhones = conversations.map(c => c.phone);
  const allContactIds = (msgContacts || []).map(c => c.id);

  // Batch: last outbound message per contact_id
  let campaignMsgMap: Record<string, { body: string; created_at: string }> = {};
  if (allContactIds.length > 0) {
    const { data: allCampMsgs } = await supabaseAdmin
      .from('sms_messages')
      .select('contact_id, body, created_at')
      .in('contact_id', allContactIds)
      .eq('direction', 'outbound')
      .order('created_at', { ascending: false });
    for (const m of (allCampMsgs || [])) {
      const phone = (msgContacts || []).find(c => c.id === m.contact_id)?.phone;
      if (phone && !campaignMsgMap[phone]) {
        campaignMsgMap[phone] = { body: m.body, created_at: m.created_at };
      }
    }
  }

  // Batch: last manual message per phone
  let manualMsgMap: Record<string, { body: string; created_at: string }> = {};
  if (allPhones.length > 0) {
    const { data: allManualMsgs } = await supabaseAdmin
      .from('sms_messages')
      .select('phone, body, created_at')
      .in('phone', allPhones)
      .is('campaign_id', null)
      .eq('direction', 'outbound')
      .order('created_at', { ascending: false });
    for (const m of (allManualMsgs || [])) {
      if (m.phone && !manualMsgMap[m.phone]) {
        manualMsgMap[m.phone] = { body: m.body, created_at: m.created_at };
      }
    }
  }

  // Batch: last reply per phone
  let replyMap: Record<string, { body: string; created_at: string; classification: string }> = {};
  if (allPhones.length > 0) {
    const { data: allReplies } = await supabaseAdmin
      .from('sms_replies')
      .select('phone, body, created_at, classification')
      .in('phone', allPhones)
      .order('created_at', { ascending: false });
    for (const r of (allReplies || [])) {
      if (!replyMap[r.phone]) {
        replyMap[r.phone] = { body: r.body, created_at: r.created_at, classification: r.classification };
      }
    }
  }

  // Enrich conversations from batch results
  for (const conv of conversations) {
    const campMsg = campaignMsgMap[conv.phone] || null;
    const manMsg = manualMsgMap[conv.phone] || null;
    const lastMsg = [campMsg, manMsg]
      .filter(Boolean)
      .sort((a, b) => new Date(b!.created_at).getTime() - new Date(a!.created_at).getTime())[0] || null;
    const reply = replyMap[conv.phone] || null;

    conv.lastDate = reply?.created_at || lastMsg?.created_at || conv.lastDate;
    conv.lastMessage = (reply?.body || lastMsg?.body || '').substring(0, 80);
    conv.hasReply = !!reply;
    conv.replyClassification = reply?.classification || null;
  }

  // Sort by last activity and paginate
  conversations.sort((a, b) => new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime());
  const total = conversations.length;
  const paged = conversations.slice(offset, offset + limit);

  console.log(`[Conversations API] Found ${paged.length} conversations (total: ${total})`);

  return NextResponse.json({
    data: paged,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { phone, message, fromNumber } = body;
  console.log(`[Conversations API] POST — Sending manual message to: ${phone}`);

  if (!phone || !message) {
    return NextResponse.json({ error: 'Phone and message are required' }, { status: 400 });
  }

  let sendFrom = fromNumber || process.env.SENDILLO_DEFAULT_NUMBER || '';

  if (!sendFrom) {
    const numRes = await fetch('https://api.sendillo.com/api/v1/numbers/purchased', {
      headers: { Authorization: `Bearer ${process.env.SENDILLO_API_KEY}` },
    });
    if (numRes.ok) {
      const numData = await numRes.json();
      const active = (numData.data || []).find((n: Record<string, unknown>) => n.messagingStatus === 'Active');
      if (active) sendFrom = active.phoneNumber as string;
    }
  }

  if (!sendFrom) {
    return NextResponse.json({ error: 'No from number available. Set SENDILLO_DEFAULT_NUMBER or pass fromNumber.' }, { status: 400 });
  }

  // Send via Sendillo
  const sendRes = await fetch('https://api.sendillo.com/api/v1/messages', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SENDILLO_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: sendFrom,
      to: phone,
      body: message,
    }),
  });

  let sendData;
  try {
    sendData = await sendRes.json();
  } catch {
    return NextResponse.json({ error: 'Sendillo returned invalid response' }, { status: 500 });
  }

  if (!sendRes.ok) {
    return NextResponse.json({ error: sendData.message || 'Failed to send' }, { status: 500 });
  }

  // Log to sms_messages with phone
  await supabaseAdmin.from('sms_messages').insert({
    direction: 'outbound',
    phone,
    body: message,
    provider_id: sendData.data?.messageId?.toString() || null,
    status: 'sent',
  });

  console.log(`[Conversations API] Message sent — provider ID: ${sendData.data?.messageId}`);
  return NextResponse.json({ success: true, messageId: sendData.data?.messageId });
}
