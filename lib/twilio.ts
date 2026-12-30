import twilio from 'twilio';
import { jwt } from 'twilio';

const accountSid = process.env.TWILIO_ACCOUNT_SID || '';
const authToken = process.env.TWILIO_AUTH_TOKEN || '';
const apiKey = process.env.TWILIO_API_KEY || '';
const apiSecret = process.env.TWILIO_API_SECRET || '';
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER || '';
const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';

let _client: twilio.Twilio | null = null;

export function getTwilioClient(): twilio.Twilio {
  if (!_client) {
    if (!accountSid || !authToken) {
      throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are required');
    }
    _client = twilio(accountSid, authToken);
  }
  return _client;
}

export function generateAccessToken(identity: string): string {
  if (!apiKey || !apiSecret) {
    throw new Error('TWILIO_API_KEY and TWILIO_API_SECRET are required');
  }

  const AccessToken = jwt.AccessToken;
  const VoiceGrant = AccessToken.VoiceGrant;

  const token = new AccessToken(accountSid, apiKey, apiSecret, {
    identity,
    ttl: 3600,
  });

  const voiceGrant = new VoiceGrant({
    outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID || '',
    incomingAllow: false,
  });

  token.addGrant(voiceGrant);
  return token.toJwt();
}

export async function makeOutboundCall(params: {
  to: string;
  sessionId: string;
  contactId: string;
}) {
  const client = getTwilioClient();

  const call = await client.calls.create({
    to: params.to,
    from: twilioPhoneNumber,
    url: `${appUrl}/api/voice/twilio/webhook?type=lead&sessionId=${params.sessionId}`,
    statusCallback: `${appUrl}/api/voice/twilio/status?sessionId=${params.sessionId}&contactId=${params.contactId}`,
    statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    statusCallbackMethod: 'POST',
    machineDetection: 'DetectMessageEnd',
    asyncAmd: 'true',
    asyncAmdStatusCallback: `${appUrl}/api/voice/twilio/amd?sessionId=${params.sessionId}&contactId=${params.contactId}`,
    asyncAmdStatusCallbackMethod: 'POST',
    timeout: 30,
  });

  return call;
}

export function generateConferenceTwiml(sessionId: string): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const response = new VoiceResponse();

  const dial = response.dial();
  dial.conference(
    {
      startConferenceOnEnter: true,
      endConferenceOnExit: false,
      waitUrl: 'http://twimlets.com/holdmusic?Bucket=com.twilio.music.classical',
      beep: 'false' as const,
    },
    `power-dialer-${sessionId}`
  );

  return response.toString();
}

export function generateLeadConferenceTwiml(sessionId: string): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const response = new VoiceResponse();

  const dial = response.dial();
  dial.conference(
    {
      startConferenceOnEnter: true,
      endConferenceOnExit: false,
      beep: 'false' as const,
    },
    `power-dialer-${sessionId}`
  );

  return response.toString();
}

export function generateHangupTwiml(): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const response = new VoiceResponse();
  response.hangup();
  return response.toString();
}

export async function endCall(callSid: string): Promise<void> {
  const client = getTwilioClient();
  await client.calls(callSid).update({ status: 'completed' });
}

export async function getConferenceParticipants(sessionId: string) {
  const client = getTwilioClient();
  const conferences = await client.conferences.list({
    friendlyName: `power-dialer-${sessionId}`,
    status: 'in-progress',
    limit: 1,
  });

  if (conferences.length === 0) return [];

  const participants = await client
    .conferences(conferences[0].sid)
    .participants.list();

  return participants;
}

export async function removeParticipantFromConference(
  sessionId: string,
  callSid: string
): Promise<void> {
  const client = getTwilioClient();
  const conferences = await client.conferences.list({
    friendlyName: `power-dialer-${sessionId}`,
    status: 'in-progress',
    limit: 1,
  });

  if (conferences.length === 0) return;

  try {
    await client
      .conferences(conferences[0].sid)
      .participants(callSid)
      .remove();
  } catch {
    // Participant may have already left
  }
}

export { twilioPhoneNumber };
