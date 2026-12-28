import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data: campaigns } = await supabaseAdmin
    .from('sms_campaigns')
    .select('*')
    .eq('status', 'active');

  if (!campaigns || campaigns.length === 0) {
    return NextResponse.json({ message: 'No campaigns to clean up' });
  }

  const results = [];

  for (const campaign of campaigns) {
    const windowEnd = new Date(campaign.created_at);
    windowEnd.setHours(windowEnd.getHours() + (campaign.response_window_hours || 48));

    if (new Date() < windowEnd) {
      results.push({ campaignId: campaign.id, status: 'still_in_window' });
      continue;
    }

    const { data: interested } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('*')
      .eq('campaign_id', campaign.id)
      .eq('reply_status', 'interested');

    if (interested && interested.length > 0) {
      for (const contact of interested) {
        const { data: existing } = await supabaseAdmin
          .from('qualified_contacts')
          .select('id')
          .eq('phone', contact.phone)
          .eq('source_campaign_id', campaign.id)
          .limit(1)
          .single();

        if (!existing) {
          const { data: reply } = await supabaseAdmin
            .from('sms_replies')
            .select('body, created_at')
            .eq('contact_id', contact.id)
            .eq('classification', 'interested')
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

          await supabaseAdmin.from('qualified_contacts').insert({
            phone: contact.phone,
            first_name: contact.first_name,
            last_name: contact.last_name,
            reply_body: reply?.body || null,
            reply_date: reply?.created_at || null,
            source_campaign_id: campaign.id,
            extra_data: contact.extra_data,
          });
        }
      }
    }

    const { data: stopContacts } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .select('phone')
      .eq('campaign_id', campaign.id)
      .eq('reply_status', 'stop');

    if (stopContacts) {
      for (const contact of stopContacts) {
        await supabaseAdmin.from('sms_suppressions').upsert(
          { phone: contact.phone, reason: 'stop', source_campaign_id: campaign.id },
          { onConflict: 'phone' }
        );
      }
    }

    const { count: deletedNonResponders } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .delete({ count: 'exact' })
      .eq('campaign_id', campaign.id)
      .eq('reply_status', 'none');

    const { count: deletedNotInterested } = await supabaseAdmin
      .from('sms_campaign_contacts')
      .delete({ count: 'exact' })
      .eq('campaign_id', campaign.id)
      .eq('reply_status', 'not_interested');

    await supabaseAdmin
      .from('sms_campaigns')
      .update({ status: 'completed', updated_at: new Date().toISOString() })
      .eq('id', campaign.id);

    results.push({
      campaignId: campaign.id,
      status: 'cleaned',
      movedToQualified: interested?.length || 0,
      deletedNonResponders: deletedNonResponders || 0,
      deletedNotInterested: deletedNotInterested || 0,
    });
  }

  return NextResponse.json({ results });
}
