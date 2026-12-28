export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed';
export type MessageDirection = 'outbound' | 'inbound';
export type MessageStatus = 'pending' | 'queued' | 'sent' | 'delivered' | 'failed';
export type SendType = 'morning' | 'evening';
export type ReplyClassification = 'interested' | 'not_interested' | 'stop' | 'question' | 'other';
export type ClassifiedBy = 'keyword' | 'ai';
export type ContactReplyStatus = 'none' | 'interested' | 'not_interested' | 'stop' | 'question' | 'other';
export type SuppressionReason = 'stop' | 'unsubscribe' | 'complaint';
export type QualifiedContactStatus = 'new' | 'contacted' | 'converted';
export type CallStatus = 'queued' | 'ringing' | 'in-progress' | 'ended';
export type CallOutcome = 'interested' | 'not_interested' | 'no_answer' | 'voicemail' | 'error' | 'completed';
export type CallListStatus = 'active' | 'paused' | 'completed';
export type CallContactStatus = 'pending' | 'calling' | 'completed' | 'failed' | 'skipped';
export type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface SmsCampaign {
  id: string;
  name: string;
  status: CampaignStatus;
  morning_message: string;
  evening_message: string;
  morning_time: string;
  evening_time: string;
  daily_limit: number;
  batch_size: number;
  batch_delay_ms: number;
  response_window_hours: number;
  total_uploaded: number;
  total_eligible: number;
  sendillo_from_number: string;
  created_at: string;
  updated_at: string;
}

export interface SmsCampaignContact {
  id: string;
  campaign_id: string;
  phone: string;
  first_name: string | null;
  last_name: string | null;
  extra_data: Record<string, unknown> | null;
  morning_sent: boolean;
  morning_sent_at: string | null;
  morning_provider_id: string | null;
  morning_status: MessageStatus;
  evening_sent: boolean;
  evening_sent_at: string | null;
  evening_provider_id: string | null;
  evening_status: MessageStatus;
  reply_status: ContactReplyStatus;
  eligible: boolean;
  created_at: string;
}

export interface SmsMessage {
  id: string;
  campaign_id: string;
  contact_id: string;
  direction: MessageDirection;
  body: string;
  provider_id: string | null;
  status: MessageStatus;
  send_type: SendType | null;
  created_at: string;
}

export interface SmsReply {
  id: string;
  campaign_id: string;
  contact_id: string;
  phone: string;
  body: string;
  classification: ReplyClassification;
  classified_by: ClassifiedBy;
  provider_id: string | null;
  processed: boolean;
  created_at: string;
}

export interface SmsSuppression {
  id: string;
  phone: string;
  reason: SuppressionReason;
  source_campaign_id: string | null;
  created_at: string;
}

export interface QualifiedContact {
  id: string;
  phone: string;
  first_name: string | null;
  last_name: string | null;
  reply_body: string | null;
  reply_date: string | null;
  source_campaign_id: string | null;
  extra_data: Record<string, unknown> | null;
  status: QualifiedContactStatus;
  created_at: string;
}

export interface SmsDeliveryEvent {
  id: string;
  message_id: string;
  provider_id: string | null;
  event_type: string;
  raw_payload: Record<string, unknown>;
  created_at: string;
}

export interface VoiceCallList {
  id: string;
  name: string;
  status: CallListStatus;
  assistant_id: string;
  phone_number_id: string;
  total_contacts: number;
  completed_calls: number;
  created_at: string;
}

export interface VoiceCallListContact {
  id: string;
  list_id: string;
  phone: string;
  name: string | null;
  extra_data: Record<string, unknown> | null;
  status: CallContactStatus;
  attempts: number;
  max_attempts: number;
  last_attempt_at: string | null;
  created_at: string;
}

export interface VoiceCall {
  id: string;
  list_id: string | null;
  contact_id: string | null;
  vapi_call_id: string | null;
  phone: string;
  name: string | null;
  assistant_id: string;
  phone_number_id: string;
  status: CallStatus;
  duration_seconds: number | null;
  ended_reason: string | null;
  outcome: CallOutcome | null;
  recording_url: string | null;
  stereo_recording_url: string | null;
  transcript: string | null;
  cost: number | null;
  created_at: string;
  ended_at: string | null;
}

export interface VoiceCallEvent {
  id: string;
  call_id: string;
  vapi_call_id: string;
  event_type: string;
  raw_payload: Record<string, unknown>;
  created_at: string;
}

export interface AppSetting {
  id: string;
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
}

export interface JobQueueItem {
  id: string;
  type: string;
  campaign_id: string | null;
  status: JobStatus;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  locked_at: string | null;
  locked_by: string | null;
  scheduled_for: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface CsvColumnMapping {
  phone: string;
  first_name?: string;
  last_name?: string;
  [key: string]: string | undefined;
}

export interface CampaignStats {
  total_sent: number;
  delivered: number;
  failed: number;
  replies: number;
  interested: number;
  not_interested: number;
  opted_out: number;
}

export interface DashboardStats {
  total_sms_sent: number;
  total_delivered: number;
  total_failed: number;
  total_replies: number;
  total_interested: number;
  total_not_interested: number;
  total_opted_out: number;
  total_voice_calls: number;
  total_successful_calls: number;
  active_campaigns: number;
}
