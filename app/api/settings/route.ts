import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  const { data } = await supabaseAdmin
    .from('app_settings')
    .select('key, value');

  const settings: Record<string, unknown> = {};
  for (const row of data || []) {
    settings[row.key] = row.value;
  }

  return NextResponse.json(settings);
}

export async function PUT(req: NextRequest) {
  const body = await req.json();

  for (const [key, value] of Object.entries(body)) {
    await supabaseAdmin
      .from('app_settings')
      .upsert(
        { key, value: typeof value === 'object' ? value : { value }, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );
  }

  return NextResponse.json({ success: true });
}
