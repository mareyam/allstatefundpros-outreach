const SENDILLO_API_URL = process.env.SENDILLO_API_URL || 'https://api.sendillo.com';
const SENDILLO_API_KEY = process.env.SENDILLO_API_KEY || '';

interface SendSmsParams {
  from: string;
  to: string;
  body: string;
  clientRef?: string;
}

interface SendSmsResponse {
  success: boolean;
  data?: {
    messageId: string;
    from: string;
    to: string;
    clientRef?: string;
  };
  error?: {
    code: string;
    message: string;
  };
}

interface BulkSmsMessage {
  to: string;
  body: string;
  clientRef?: string;
}

interface BulkSmsParams {
  from: string;
  messages: BulkSmsMessage[];
}

interface BulkSmsResponse {
  success: boolean;
  data?: {
    batchId: string;
    accepted: number;
    rejected: number;
  };
  error?: {
    code: string;
    message: string;
  };
}

async function sendilloFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${SENDILLO_API_URL}${endpoint}`;
  console.log(`[Sendillo] ${options.method || 'GET'} ${url}`);
  const response = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${SENDILLO_API_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const text = await response.text();
  try {
    const data = JSON.parse(text);
    console.log(`[Sendillo] Response ${response.status}:`, JSON.stringify(data).substring(0, 200));
    return data as T;
  } catch {
    console.log(`[Sendillo] Non-JSON response (${response.status}):`, text.substring(0, 200));
    return { success: false, error: { code: 'PARSE_ERROR', message: `HTTP ${response.status}: non-JSON response` } } as T;
  }
}

export async function sendSms(params: SendSmsParams): Promise<SendSmsResponse> {
  const payload = {
    from: params.from,
    to: params.to,
    body: params.body,
    ...(params.clientRef ? { clientRef: params.clientRef } : {}),
  };
  return sendilloFetch<SendSmsResponse>('/api/v1/messages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendBulkSms(params: BulkSmsParams): Promise<BulkSmsResponse> {
  return sendilloFetch<BulkSmsResponse>('/messaging/bulk-sms', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getWalletBalance() {
  return sendilloFetch<{ success: boolean; data: { balance: number; currency: string } }>('/wallet/balance');
}

export async function getPurchasedNumbers() {
  return sendilloFetch<{
    success: boolean;
    data: Array<{
      id: string;
      phoneNumber: string;
      numberStatus: string;
      messagingStatus: string;
      capabilities: string;
    }>;
  }>('/numbers/purchased');
}

export function classifyReply(body: string): { classification: string; classifiedBy: 'keyword' | 'ai' } {
  const normalized = body.trim().toUpperCase();

  const stopKeywords = ['STOP', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'];
  if (stopKeywords.includes(normalized)) {
    return { classification: 'stop', classifiedBy: 'keyword' };
  }

  const notInterestedKeywords = ['NO', 'NOT INTERESTED', 'REMOVE', 'NO THANKS', 'NO THANK YOU'];
  if (notInterestedKeywords.includes(normalized)) {
    return { classification: 'not_interested', classifiedBy: 'keyword' };
  }

  const interestedKeywords = ['YES', 'INTERESTED', 'TELL ME MORE', 'INFO', 'INFORMATION', 'YES PLEASE', 'SURE', 'OK', 'OKAY'];
  if (interestedKeywords.includes(normalized)) {
    return { classification: 'interested', classifiedBy: 'keyword' };
  }

  if (normalized.includes('STOP') || normalized.includes('UNSUBSCRIBE')) {
    return { classification: 'stop', classifiedBy: 'keyword' };
  }

  if (normalized.includes('?')) {
    return { classification: 'question', classifiedBy: 'keyword' };
  }

  return { classification: 'other', classifiedBy: 'keyword' };
}
