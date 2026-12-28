import Papa from 'papaparse';
import { normalizePhone, isValidPhone } from './phone-utils';

export interface CsvParseResult {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  phoneColumn: string | null;
}

export interface CsvValidationResult {
  validContacts: Array<{
    phone: string;
    firstName: string | null;
    lastName: string | null;
    extraData: Record<string, string>;
  }>;
  invalidNumbers: string[];
  duplicates: string[];
  totalValid: number;
  totalInvalid: number;
  totalDuplicates: number;
}

export function parseCsv(csvText: string): CsvParseResult {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  const headers = result.meta.fields || [];
  const phoneColumn = detectPhoneColumn(headers);

  return {
    headers,
    rows: result.data,
    totalRows: result.data.length,
    phoneColumn,
  };
}

export function detectPhoneColumn(headers: string[]): string | null {
  const phonePatterns = [
    /^phone$/i,
    /^phone.?number$/i,
    /^mobile$/i,
    /^cell$/i,
    /^tel$/i,
    /^telephone$/i,
    /^contact.?number$/i,
    /^sms$/i,
    /phone/i,
    /mobile/i,
    /cell/i,
  ];

  for (const pattern of phonePatterns) {
    const match = headers.find((h) => pattern.test(h));
    if (match) return match;
  }
  return null;
}

export function validateAndDedup(
  rows: Record<string, string>[],
  phoneColumn: string,
  columnMapping: { firstName?: string; lastName?: string }
): CsvValidationResult {
  const seen = new Set<string>();
  const validContacts: CsvValidationResult['validContacts'] = [];
  const invalidNumbers: string[] = [];
  const duplicates: string[] = [];

  for (const row of rows) {
    const rawPhone = row[phoneColumn];
    if (!rawPhone) continue;

    const phone = normalizePhone(rawPhone);

    if (!isValidPhone(phone)) {
      invalidNumbers.push(rawPhone);
      continue;
    }

    if (seen.has(phone)) {
      duplicates.push(rawPhone);
      continue;
    }

    seen.add(phone);

    const extraData: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) {
      if (
        key !== phoneColumn &&
        key !== columnMapping.firstName &&
        key !== columnMapping.lastName
      ) {
        extraData[key] = value;
      }
    }

    validContacts.push({
      phone,
      firstName: columnMapping.firstName ? row[columnMapping.firstName] || null : null,
      lastName: columnMapping.lastName ? row[columnMapping.lastName] || null : null,
      extraData,
    });
  }

  return {
    validContacts,
    invalidNumbers,
    duplicates,
    totalValid: validContacts.length,
    totalInvalid: invalidNumbers.length,
    totalDuplicates: duplicates.length,
  };
}
