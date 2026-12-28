const VAPI_API_URL = 'https://api.vapi.ai';
const VAPI_API_KEY = process.env.VAPI_API_KEY || '';

async function vapiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${VAPI_API_URL}${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${VAPI_API_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(`VAPI API error ${response.status}: ${JSON.stringify(error)}`);
  }

  return response.json() as Promise<T>;
}

export interface CreateCallParams {
  assistantId: string;
  phoneNumberId: string;
  customer: {
    number: string;
    name?: string;
  };
  assistantOverrides?: Record<string, unknown>;
}

export interface VapiCall {
  id: string;
  status: string;
  type: string;
  endedReason?: string;
  cost?: number;
  startedAt?: string;
  endedAt?: string;
  transcript?: string;
  recordingUrl?: string;
  stereoRecordingUrl?: string;
  artifact?: {
    recordingUrl?: string;
    stereoRecordingUrl?: string;
    transcript?: string;
    messages?: Array<{ role: string; message: string }>;
  };
}

export interface VapiAssistant {
  id: string;
  name: string;
  firstMessage?: string;
  model?: Record<string, unknown>;
  voice?: Record<string, unknown>;
}

export async function createOutboundCall(params: CreateCallParams): Promise<VapiCall> {
  return vapiFetch<VapiCall>('/call', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getCall(callId: string): Promise<VapiCall> {
  return vapiFetch<VapiCall>(`/call/${callId}`);
}

export async function listCalls(limit = 50, offset = 0): Promise<VapiCall[]> {
  return vapiFetch<VapiCall[]>(`/call?limit=${limit}&offset=${offset}`);
}

export async function listAssistants(): Promise<VapiAssistant[]> {
  return vapiFetch<VapiAssistant[]>('/assistant');
}

export async function getAssistant(assistantId: string): Promise<VapiAssistant> {
  return vapiFetch<VapiAssistant>(`/assistant/${assistantId}`);
}

export async function listPhoneNumbers(): Promise<Array<{ id: string; number: string; name?: string }>> {
  return vapiFetch('/phone-number');
}
