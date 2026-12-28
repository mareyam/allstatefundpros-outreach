import { NextRequest, NextResponse } from 'next/server';
import { parseCsv, validateAndDedup } from '@/lib/csv-parser';

export async function POST(req: NextRequest) {
  const { csvText } = await req.json();
  if (!csvText) return NextResponse.json({ error: 'No CSV data' }, { status: 400 });

  const result = parseCsv(csvText);
  return NextResponse.json(result);
}

export async function PUT(req: NextRequest) {
  const { rows, phoneColumn, firstNameCol, lastNameCol } = await req.json();
  if (!rows || !phoneColumn) {
    return NextResponse.json({ error: 'rows and phoneColumn required' }, { status: 400 });
  }

  const result = validateAndDedup(rows, phoneColumn, {
    firstName: firstNameCol,
    lastName: lastNameCol,
  });

  return NextResponse.json(result);
}
