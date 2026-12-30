import { NextRequest, NextResponse } from 'next/server';
import { generateConferenceTwiml, generateLeadConferenceTwiml, generateHangupTwiml } from '@/lib/twilio';

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  let type = url.searchParams.get('type');
  let sessionId = url.searchParams.get('sessionId');

  // Agent WebRTC sends sessionId as POST form data; type may be in URL or form data
  if (!type || !sessionId) {
    const formData = await request.formData();
    if (!type) type = (formData.get('type') as string) || null;
    if (!sessionId) sessionId = (formData.get('sessionId') as string) || null;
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
