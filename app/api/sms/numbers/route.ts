import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch('https://api.sendillo.com/api/v1/numbers/purchased', {
      headers: { Authorization: `Bearer ${process.env.SENDILLO_API_KEY}` },
    });
    if (!res.ok) return NextResponse.json({ numbers: [] });
    const data = await res.json();
    const numbers = (data.data || []).map((n: Record<string, unknown>) => ({
      number: n.phoneNumber,
      status: n.messagingStatus || 'Unknown',
    }));
    return NextResponse.json({ numbers });
  } catch {
    return NextResponse.json({ numbers: [] });
  }
}
