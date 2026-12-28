'use client';

import { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';

function WebhookUrl({ path }: { path: string }) {
  const [origin, setOrigin] = useState('');
  useEffect(() => { setOrigin(window.location.origin); }, []);
  return (
    <div className="bg-muted rounded-lg px-4 py-2 font-mono text-sm break-all">
      {origin ? `${origin}${path}` : path}
    </div>
  );
}

interface Settings {
  sendillo_api_key: string;
  sendillo_api_url: string;
  sendillo_webhook_secret: string;
  vapi_api_key: string;
  vapi_assistant_id: string;
  vapi_phone_number_id: string;
  default_morning_time: string;
  default_evening_time: string;
  default_daily_limit: number;
  default_batch_size: number;
  default_batch_delay_ms: number;
  default_response_window_hours: number;
}

const defaultSettings: Settings = {
  sendillo_api_key: '',
  sendillo_api_url: 'https://api.sendillo.com',
  sendillo_webhook_secret: '',
  vapi_api_key: '',
  vapi_assistant_id: '',
  vapi_phone_number_id: '',
  default_morning_time: '09:00',
  default_evening_time: '17:00',
  default_daily_limit: 5000,
  default_batch_size: 100,
  default_batch_delay_ms: 1000,
  default_response_window_hours: 48,
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          setSettings({ ...defaultSettings, ...data });
        }
      } catch { /* */ }
    }
    load();
  }, []);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (res.ok) setSaved(true);
    } catch { /* */ }
    finally { setSaving(false); }
  }

  function update(key: keyof Settings, value: string | number) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">Configure API connections and defaults</p>
      </div>

      <div className="space-y-8 max-w-2xl">
        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <h2 className="text-lg font-semibold">Sendillo SMS</h2>
          <div>
            <label className="block text-sm font-medium mb-1">API Key</label>
            <input type="password" value={settings.sendillo_api_key}
              onChange={(e) => update('sendillo_api_key', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">API Base URL</label>
            <input type="text" value={settings.sendillo_api_url}
              onChange={(e) => update('sendillo_api_url', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Webhook Secret</label>
            <input type="password" value={settings.sendillo_webhook_secret}
              onChange={(e) => update('sendillo_webhook_secret', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Webhook URL (configure in Sendillo)</label>
            <WebhookUrl path="/api/sms/webhook" />
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <h2 className="text-lg font-semibold">VAPI Voice AI</h2>
          <div>
            <label className="block text-sm font-medium mb-1">API Key</label>
            <input type="password" value={settings.vapi_api_key}
              onChange={(e) => update('vapi_api_key', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Default Assistant ID</label>
            <input type="text" value={settings.vapi_assistant_id}
              onChange={(e) => update('vapi_assistant_id', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Default Phone Number ID</label>
            <input type="text" value={settings.vapi_phone_number_id}
              onChange={(e) => update('vapi_phone_number_id', e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Voice Webhook URL (configure in VAPI)</label>
            <WebhookUrl path="/api/voice/webhook" />
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 space-y-4">
          <h2 className="text-lg font-semibold">Campaign Defaults</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Morning Send Time</label>
              <input type="time" value={settings.default_morning_time}
                onChange={(e) => update('default_morning_time', e.target.value)}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Evening Send Time</label>
              <input type="time" value={settings.default_evening_time}
                onChange={(e) => update('default_evening_time', e.target.value)}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Daily Limit</label>
              <input type="number" value={settings.default_daily_limit}
                onChange={(e) => update('default_daily_limit', Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Batch Size</label>
              <input type="number" value={settings.default_batch_size}
                onChange={(e) => update('default_batch_size', Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Batch Delay (ms)</label>
              <input type="number" value={settings.default_batch_delay_ms}
                onChange={(e) => update('default_batch_delay_ms', Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Response Window (hours)</label>
              <input type="number" value={settings.default_response_window_hours}
                onChange={(e) => update('default_response_window_hours', Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
          {saved && <span className="text-sm text-success">Settings saved successfully</span>}
        </div>
      </div>
    </div>
  );
}
