'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';

interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  phoneColumn: string | null;
}

interface ValidationResult {
  totalValid: number;
  totalInvalid: number;
  totalDuplicates: number;
  invalidNumbers: string[];
}

export default function NewCampaignPage() {
  const router = useRouter();
  const [step, setStep] = useState<'details' | 'upload' | 'mapping' | 'preview' | 'confirm'>('details');
  const [name, setName] = useState('');
  const [morningMessage, setMorningMessage] = useState('');
  const [eveningMessage, setEveningMessage] = useState('');
  const [morningTime, setMorningTime] = useState('09:00');
  const [eveningTime, setEveningTime] = useState('17:00');
  const [dailyLimit, setDailyLimit] = useState(5000);
  const [batchSize, setBatchSize] = useState(100);
  const [batchDelay, setBatchDelay] = useState(1000);
  const [responseWindow, setResponseWindow] = useState(48);
  const [fromNumber, setFromNumber] = useState('');

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [phoneColumn, setPhoneColumn] = useState('');
  const [firstNameCol, setFirstNameCol] = useState('');
  const [lastNameCol, setLastNameCol] = useState('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleFileUpload = useCallback(async (file: File) => {
    setCsvFile(file);
    setError('');
    const text = await file.text();
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText: text }),
      });
      if (!res.ok) throw new Error('Failed to parse CSV');
      const data: ParsedCsv = await res.json();
      setParsed(data);
      if (data.phoneColumn) setPhoneColumn(data.phoneColumn);
      setStep('mapping');
    } catch {
      setError('Failed to parse CSV file. Make sure it is a valid CSV.');
    }
  }, []);

  const handleValidate = async () => {
    if (!parsed || !phoneColumn) return;
    try {
      const res = await fetch('/api/upload', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: parsed.rows,
          phoneColumn,
          firstNameCol: firstNameCol || undefined,
          lastNameCol: lastNameCol || undefined,
        }),
      });
      if (!res.ok) throw new Error('Validation failed');
      const data: ValidationResult = await res.json();
      setValidation(data);
      setStep('preview');
    } catch {
      setError('Failed to validate contacts.');
    }
  };

  const handleCreate = async () => {
    if (!parsed || !validation) return;
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          morningMessage,
          eveningMessage,
          morningTime,
          eveningTime,
          dailyLimit,
          batchSize,
          batchDelayMs: batchDelay,
          responseWindowHours: responseWindow,
          fromNumber,
          rows: parsed.rows,
          phoneColumn,
          firstNameCol: firstNameCol || undefined,
          lastNameCol: lastNameCol || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create campaign');
      }
      const campaign = await res.json();
      router.push(`/campaigns/${campaign.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create campaign');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">New SMS Campaign</h1>
        <p className="text-muted-foreground mt-1">Set up a new bulk SMS campaign</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 mb-6">{error}</div>
      )}

      <div className="flex gap-2 mb-8">
        {(['details', 'upload', 'mapping', 'preview', 'confirm'] as const).map((s, i) => (
          <div key={s} className={`flex items-center gap-2 ${i > 0 ? 'ml-2' : ''}`}>
            {i > 0 && <div className="w-8 h-px bg-border" />}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              step === s ? 'bg-primary text-white' :
              (['details', 'upload', 'mapping', 'preview', 'confirm'].indexOf(step) > i) ? 'bg-success text-white' :
              'bg-muted text-muted-foreground'
            }`}>
              {i + 1}
            </div>
            <span className="text-sm capitalize hidden sm:inline">{s}</span>
          </div>
        ))}
      </div>

      {step === 'details' && (
        <div className="bg-card rounded-xl border border-border p-6 space-y-6 max-w-2xl">
          <div>
            <label className="block text-sm font-medium mb-1">Campaign Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="January Outreach" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">From Phone Number</label>
            <input type="text" value={fromNumber} onChange={(e) => setFromNumber(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="+1XXXXXXXXXX" />
            <p className="text-xs text-muted-foreground mt-1">Must be a Sendillo purchased number</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Morning Message</label>
              <textarea value={morningMessage} onChange={(e) => setMorningMessage(e.target.value)}
                rows={4} className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="Good morning! ..." />
              <p className="text-xs text-muted-foreground mt-1">{morningMessage.length} chars</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Evening Message</label>
              <textarea value={eveningMessage} onChange={(e) => setEveningMessage(e.target.value)}
                rows={4} className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="Following up ..." />
              <p className="text-xs text-muted-foreground mt-1">{eveningMessage.length} chars</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Morning Send Time</label>
              <input type="time" value={morningTime} onChange={(e) => setMorningTime(e.target.value)}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Evening Send Time</label>
              <input type="time" value={eveningTime} onChange={(e) => setEveningTime(e.target.value)}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Daily Limit</label>
              <input type="number" value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Batch Size</label>
              <input type="number" value={batchSize} onChange={(e) => setBatchSize(Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Batch Delay (ms)</label>
              <input type="number" value={batchDelay} onChange={(e) => setBatchDelay(Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Response Window (hrs)</label>
              <input type="number" value={responseWindow} onChange={(e) => setResponseWindow(Number(e.target.value))}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" />
            </div>
          </div>
          <Button onClick={() => setStep('upload')} disabled={!name || !morningMessage || !eveningMessage || !fromNumber}>
            Next: Upload CSV
          </Button>
        </div>
      )}

      {step === 'upload' && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl">
          <div
            className="border-2 border-dashed border-border rounded-lg p-12 text-center cursor-pointer hover:border-primary transition-colors"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) handleFileUpload(e.dataTransfer.files[0]); }}
            onClick={() => { const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv'; input.onchange = (e) => { const file = (e.target as HTMLInputElement).files?.[0]; if (file) handleFileUpload(file); }; input.click(); }}
          >
            <p className="text-lg font-medium">Drop CSV file here or click to browse</p>
            <p className="text-muted-foreground mt-2">Accepts .csv files with phone numbers</p>
            {csvFile && <p className="text-sm text-primary mt-4">Selected: {csvFile.name}</p>}
          </div>
          <div className="flex gap-2 mt-6">
            <Button variant="outline" onClick={() => setStep('details')}>Back</Button>
          </div>
        </div>
      )}

      {step === 'mapping' && parsed && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl space-y-6">
          <p className="text-sm text-muted-foreground">Found {parsed.totalRows} rows with {parsed.headers.length} columns</p>
          <div>
            <label className="block text-sm font-medium mb-1">Phone Number Column *</label>
            <select value={phoneColumn} onChange={(e) => setPhoneColumn(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background">
              <option value="">Select column...</option>
              {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">First Name Column (optional)</label>
            <select value={firstNameCol} onChange={(e) => setFirstNameCol(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background">
              <option value="">None</option>
              {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Last Name Column (optional)</label>
            <select value={lastNameCol} onChange={(e) => setLastNameCol(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background">
              <option value="">None</option>
              {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto">
            <p className="text-sm font-medium mb-2">Preview (first 5 rows)</p>
            <table className="w-full text-sm border border-border">
              <thead>
                <tr className="bg-muted/50">{parsed.headers.map((h) => <th key={h} className="px-3 py-2 text-left border-b border-border">{h}</th>)}</tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, 5).map((row, i) => (
                  <tr key={i} className="border-b border-border">
                    {parsed.headers.map((h) => <td key={h} className="px-3 py-2">{row[h]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('upload')}>Back</Button>
            <Button onClick={handleValidate} disabled={!phoneColumn}>Validate Contacts</Button>
          </div>
        </div>
      )}

      {step === 'preview' && validation && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl space-y-6">
          <h2 className="text-lg font-semibold">Validation Results</h2>
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-green-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-green-700">{validation.totalValid.toLocaleString()}</p>
              <p className="text-sm text-green-600">Valid contacts</p>
            </div>
            <div className="bg-red-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-red-700">{validation.totalInvalid}</p>
              <p className="text-sm text-red-600">Invalid numbers</p>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-yellow-700">{validation.totalDuplicates}</p>
              <p className="text-sm text-yellow-600">Duplicates removed</p>
            </div>
          </div>
          {validation.invalidNumbers.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Show invalid numbers ({validation.totalInvalid})</summary>
              <div className="mt-2 max-h-40 overflow-y-auto bg-muted rounded p-3">
                {validation.invalidNumbers.map((n, i) => <div key={i}>{n}</div>)}
              </div>
            </details>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('mapping')}>Back</Button>
            <Button onClick={() => setStep('confirm')}>Review &amp; Create</Button>
          </div>
        </div>
      )}

      {step === 'confirm' && validation && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl space-y-4">
          <h2 className="text-lg font-semibold">Confirm Campaign</h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div><span className="text-muted-foreground">Name:</span> {name}</div>
            <div><span className="text-muted-foreground">From:</span> {fromNumber}</div>
            <div><span className="text-muted-foreground">Eligible contacts:</span> {validation.totalValid.toLocaleString()}</div>
            <div><span className="text-muted-foreground">Daily limit:</span> {dailyLimit.toLocaleString()}</div>
            <div><span className="text-muted-foreground">Morning:</span> {morningTime}</div>
            <div><span className="text-muted-foreground">Evening:</span> {eveningTime}</div>
            <div><span className="text-muted-foreground">Batch size:</span> {batchSize}</div>
            <div><span className="text-muted-foreground">Response window:</span> {responseWindow}h</div>
          </div>
          <div className="bg-muted rounded-lg p-3 text-sm">
            <p className="font-medium">Morning message:</p>
            <p className="mt-1 whitespace-pre-wrap">{morningMessage}</p>
          </div>
          <div className="bg-muted rounded-lg p-3 text-sm">
            <p className="font-medium">Evening message:</p>
            <p className="mt-1 whitespace-pre-wrap">{eveningMessage}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('preview')}>Back</Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? 'Creating...' : 'Create Campaign'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
