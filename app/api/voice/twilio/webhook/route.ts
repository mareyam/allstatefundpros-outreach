import { NextRequest, NextResponse } from 'next/server';
import { generateConferenceTwiml, generateLeadConferenceTwiml, generateHangupTwiml } from '@/lib/twilio';

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  let type = url.searchParams.get('type');
  let sessionId = url.searchParams.get('sessionId');

  // Agent WebRTC connections send params as POST form data, not URL query params
  if (!type) {
    const formData = await request.formData();
    type = (formData.get('type') as string) || null;
    sessionId = sessionId || (formData.get('sessionId') as string) || 'default';
  }
  sessionId = sessionId || 'default';

  if (type === 'agent') {
    const twiml = generateConferenceTwiml(sessionId);
    return new NextResponse(twiml, {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  if (type === 'lead') {
    // With async AMD, lead joins conference immediately — AMD result comes separately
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
