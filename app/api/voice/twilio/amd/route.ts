import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { endCall } from '@/lib/twilio';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const contactId = url.searchParams.get('contactId');

    const formData = await request.formData();
    const callSid = formData.get('CallSid') as string;
    const answeredBy = formData.get('AnsweredBy') as string;

    const machineValues = [
      'machine_start',
      'machine_end_beep',
      'machine_end_silence',
      'machine_end_other',
      'fax',
    ];

    if (machineValues.includes(answeredBy)) {
      await endCall(callSid);

      await supabase
        .from('voice_calls')
        .update({
          status: 'ended',
          outcome: 'voicemail',
          ended_reason: answeredBy,
          ended_at: new Date().toISOString(),
        })
        .eq('vapi_call_id', callSid);

      if (contactId) {
        await supabase
          .from('voice_call_list_contacts')
          .update({ status: 'completed' })
          .eq('id', contactId);
      }
    }

    return new NextResponse('<Response/>', {
      headers: { 'Content-Type': 'text/xml' },
    });
  } catch {
    return new NextResponse('<Response/>', {
      headers: { 'Content-Type': 'text/xml' },
    });
  }
}
