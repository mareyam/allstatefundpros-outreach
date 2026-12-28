import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import Papa from 'papaparse';
import { normalizePhone, isValidPhone } from '@/lib/phone-utils';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const contactsListId = searchParams.get('contacts');

  if (contactsListId) {
    const { data, error } = await supabaseAdmin
      .from('voice_call_list_contacts')
      .select('id, phone, name, status, created_at')
      .eq('list_id', contactsListId)
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }

  const { data, error } = await supabaseAdmin
    .from('voice_call_lists')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (body.addContact) {
    const { listId, phone, name: contactName } = body;
    if (!listId || !phone) {
      return NextResponse.json({ error: 'listId and phone required' }, { status: 400 });
    }
    const normalized = normalizePhone(phone);
    const { error } = await supabaseAdmin.from('voice_call_list_contacts').insert({
      list_id: listId,
      phone: normalized,
      name: contactName || null,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { count } = await supabaseAdmin
      .from('voice_call_list_contacts')
      .select('*', { count: 'exact', head: true })
      .eq('list_id', listId);
    await supabaseAdmin.from('voice_call_lists').update({ total_contacts: count || 0 }).eq('id', listId);
    return NextResponse.json({ success: true }, { status: 201 });
  }

  const { name, csvText } = body;
  const assistantId = body.assistantId || process.env.VAPI_ASSISTANT_ID;
  const phoneNumberId = body.phoneNumberId || process.env.VAPI_PHONE_NUMBER_ID;

  if (!name) {
    return NextResponse.json({ error: 'name required' }, { status: 400 });
  }
  if (!assistantId || !phoneNumberId) {
    return NextResponse.json({ error: 'VAPI assistant or phone number not configured' }, { status: 500 });
  }

  let contacts: Array<{ phone: string; name: string | null }> = [];

  if (csvText) {
    const parsed = Papa.parse<Record<string, string>>(csvText, { header: true, skipEmptyLines: true });
    for (const row of parsed.data) {
      const rawPhone = row.phone || row.Phone || row['Phone Number'] || Object.values(row)[0];
      if (!rawPhone) continue;
      const phone = normalizePhone(rawPhone);
      if (isValidPhone(phone)) {
        contacts.push({
          phone,
          name: row.name || row.Name || row['Full Name'] || null,
        });
      }
    }
  }

  const { data: list, error } = await supabaseAdmin
    .from('voice_call_lists')
    .insert({
      name,
      assistant_id: assistantId,
      phone_number_id: phoneNumberId,
      total_contacts: contacts.length,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (contacts.length > 0) {
    const BATCH = 500;
    for (let i = 0; i < contacts.length; i += BATCH) {
      const batch = contacts.slice(i, i + BATCH).map((c) => ({
        list_id: list.id,
        phone: c.phone,
        name: c.name,
      }));
      await supabaseAdmin.from('voice_call_list_contacts').insert(batch);
    }
  }

  return NextResponse.json(list, { status: 201 });
}

export async function PUT(req: NextRequest) {
  const { id, status } = await req.json();
  if (!id || !status) {
    return NextResponse.json({ error: 'id and status required' }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from('voice_call_lists')
    .update({ status })
    .eq('id', id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
