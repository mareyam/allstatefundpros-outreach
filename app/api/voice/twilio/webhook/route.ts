import { NextRequest, NextResponse } from 'next/server';
import { generateConferenceTwiml, generateLeadConferenceTwiml, generateHangupTwiml } from '@/lib/twilio';

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const type = url.searchParams.get('type');
  const sessionId = url.searchParams.get('sessionId') || 'default';

  const formData = await request.formData();
  const answeredBy = formData.get('AnsweredBy') as string | null;

  if (type === 'agent') {
    // Agent connecting from browser — put them in the conference
    const twiml = generateConferenceTwiml(sessionId);
    return new NextResponse(twiml, {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  if (type === 'lead') {
    // Lead answered — check if human or machine
    if (answeredBy && (answeredBy === 'machine_start' || answeredBy === 'fax')) {
      // Voicemail or fax — hang up
      const twiml = generateHangupTwiml();
      return new NextResponse(twiml, {
        headers: { 'Content-Type': 'text/xml' },
      });
    }

    // Human answered — put them in the conference with the agent
    const twiml = generateLeadConferenceTwiml(sessionId);
    return new NextResponse(twiml, {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  // Default: hang up
  const twiml = generateHangupTwiml();
  return new NextResponse(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}

// Twilio sends GET for some webhook configurations
export async function GET(request: NextRequest) {
  return POST(request);
}
