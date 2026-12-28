'use client';

import { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';

interface GuardrailSettings {
  callingDays: { [key: string]: boolean };
  startTime: string;
  endTime: string;
  timezone: string;
  maxCallsPerDay: number;
  maxDaysToCall: number;
  maxAttempts: number;
  cooldownMinutes: number;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TIMEZONES = ['US/Eastern', 'US/Central', 'US/Mountain', 'US/Pacific', 'UTC'];

const defaultSettings: GuardrailSettings = {
  callingDays: { Monday: true, Tuesday: true, Wednesday: true, Thursday: true, Friday: true, Saturday: false, Sunday: false },
  startTime: '10:00',
  endTime: '17:00',
  timezone: 'US/Eastern',
  maxCallsPerDay: 1,
  maxDaysToCall: 3,
  maxAttempts: 3,
  cooldownMinutes: 60,
};

export default function GuardrailsPage() {
  const [settings, setSettings] = useState<GuardrailSettings>(defaultSettings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          if (data.voice_guardrails) {
            setSettings(prev => ({ ...prev, ...data.voice_guardrails }));
          }
        }
      } catch { /* */ }
    }
    load();
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'voice_guardrails', value: settings }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch { /* */ }
    finally { setSaving(false); }
  }

  function toggleDay(day: string) {
    setSettings(prev => ({
      ...prev,
      callingDays: { ...prev.callingDays, [day]: !prev.callingDays[day] },
    }));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Guardrails</h1>
          <p className="text-muted-foreground mt-1">Configure calling hours and limits</p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Settings'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calling Hours */}
        <div className="bg-card rounded-xl border border-border p-6 space-y-5">
          <h2 className="text-lg font-semibold">Calling Hours</h2>

          <div>
            <label className="block text-sm font-medium mb-2">Active Days</label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(day => (
                <button
                  key={day}
                  onClick={() => toggleDay(day)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    settings.callingDays[day]
                      ? 'bg-primary text-white'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Start Time</label>
              <input type="time" value={settings.startTime}
                onChange={(e) => setSettings(prev => ({ ...prev, startTime: e.target.value }))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">End Time</label>
              <input type="time" value={settings.endTime}
                onChange={(e) => setSettings(prev => ({ ...prev, endTime: e.target.value }))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Timezone</label>
            <select value={settings.timezone}
              onChange={(e) => setSettings(prev => ({ ...prev, timezone: e.target.value }))}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background">
              {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </div>

          <p className="text-xs text-muted-foreground">
            Enforced server-side. Calls outside these hours will be queued for the next window.
          </p>
        </div>

        {/* Call Limits */}
        <div className="bg-card rounded-xl border border-border p-6 space-y-5">
          <h2 className="text-lg font-semibold">Call Limits</h2>

          <div>
            <label className="block text-sm font-medium mb-1">Max calls per contact per day</label>
            <input type="number" min={1} max={10} value={settings.maxCallsPerDay}
              onChange={(e) => setSettings(prev => ({ ...prev, maxCallsPerDay: parseInt(e.target.value) || 1 }))}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Max days to attempt a contact</label>
            <input type="number" min={1} max={30} value={settings.maxDaysToCall}
              onChange={(e) => setSettings(prev => ({ ...prev, maxDaysToCall: parseInt(e.target.value) || 3 }))}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Max total attempts per contact</label>
            <input type="number" min={1} max={20} value={settings.maxAttempts}
              onChange={(e) => setSettings(prev => ({ ...prev, maxAttempts: parseInt(e.target.value) || 3 }))}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Cooldown between attempts (minutes)</label>
            <input type="number" min={5} max={1440} value={settings.cooldownMinutes}
              onChange={(e) => setSettings(prev => ({ ...prev, cooldownMinutes: parseInt(e.target.value) || 60 }))}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
          </div>

          <p className="text-xs text-muted-foreground">
            Contacts exceeding these limits will be skipped and marked as ineligible.
          </p>
        </div>
      </div>
    </div>
  );
}
