'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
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

type Step = 'upload' | 'mapping' | 'details' | 'preview' | 'confirm';
const STEPS: Step[] = ['upload', 'mapping', 'details', 'preview', 'confirm'];

export default function NewCampaignPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('upload');
  const [name, setName] = useState('');
  const [morningMessage, setMorningMessage] = useState('');
  const [eveningMessage, setEveningMessage] = useState('');
  const [morningTime, setMorningTime] = useState('09:00');
  const [eveningTime, setEveningTime] = useState('16:00');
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
  const [companyCol, setCompanyCol] = useState('');
  const [emailCol, setEmailCol] = useState('');
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [activeTextarea, setActiveTextarea] = useState<'morning' | 'evening' | null>(null);
  const [sendilloNumbers, setSendilloNumbers] = useState<{ number: string; status: string }[]>([]);
  const [loadingNumbers, setLoadingNumbers] = useState(false);

  useEffect(() => {
    setLoadingNumbers(true);
    fetch('/api/sms/numbers').then(r => r.json()).then(data => {
      setSendilloNumbers(data.numbers || []);
      const active = (data.numbers || []).find((n: { status: string }) => n.status === 'Active');
      if (active) setFromNumber(active.number);
    }).catch(() => {}).finally(() => setLoadingNumbers(false));
  }, []);

  const morningRef = useRef<HTMLTextAreaElement>(null);
  const eveningRef = useRef<HTMLTextAreaElement>(null);

  const availableVariables = parsed
    ? parsed.headers.filter(h => h !== phoneColumn).map(h => `{${h}}`)
    : [];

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
      setStep('details');
    } catch {
      setError('Failed to validate contacts.');
    }
  };

  function insertVariable(variable: string) {
    const ref = activeTextarea === 'evening' ? eveningRef : morningRef;
    const setter = activeTextarea === 'evening' ? setEveningMessage : setMorningMessage;
    const current = activeTextarea === 'evening' ? eveningMessage : morningMessage;

    if (ref.current) {
      const start = ref.current.selectionStart;
      const end = ref.current.selectionEnd;
      const newText = current.slice(0, start) + variable + current.slice(end);
      setter(newText);
      setTimeout(() => {
        ref.current!.focus();
        ref.current!.selectionStart = ref.current!.selectionEnd = start + variable.length;
      }, 0);
    } else {
      setter(current + variable);
    }
  }

  function handleDragStart(e: React.DragEvent, variable: string) {
    e.dataTransfer.setData('text/plain', variable);
    e.dataTransfer.effectAllowed = 'copy';
  }

  function handleDrop(e: React.DragEvent, target: 'morning' | 'evening') {
    e.preventDefault();
    const variable = e.dataTransfer.getData('text/plain');
    if (!variable.startsWith('{')) return;

    const ref = target === 'evening' ? eveningRef : morningRef;
    const setter = target === 'evening' ? setEveningMessage : setMorningMessage;
    const current = target === 'evening' ? eveningMessage : morningMessage;

    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const textNode = ref.current;
      textNode.focus();

      const pos = textNode.selectionStart;
      const newText = current.slice(0, pos) + variable + current.slice(pos);
      setter(newText);
    } else {
      setter(current + variable);
    }
  }

  const handleCreate = async () => {
    if (!parsed || !validation) return;
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, morningMessage, eveningMessage, morningTime, eveningTime,
          dailyLimit, batchSize, batchDelayMs: batchDelay,
          responseWindowHours: responseWindow, fromNumber,
          csvFilename: csvFile?.name || undefined,
          rows: parsed.rows, phoneColumn,
          firstNameCol: firstNameCol || undefined,
          lastNameCol: lastNameCol || undefined,
          companyCol: companyCol || undefined,
          emailCol: emailCol || undefined,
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

  function renderMessagePreview(msg: string) {
    if (!parsed || parsed.rows.length === 0) return msg;
    const sampleRow = parsed.rows[0];
    let preview = msg;
    for (const header of parsed.headers) {
      preview = preview.replaceAll(`{${header}}`, sampleRow[header] || '');
    }
    return preview;
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold">New SMS Campaign</h1>
        <p className="text-muted-foreground mt-1">Set up a new bulk SMS campaign</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 mb-6">{error}</div>
      )}

      {/* Step indicators */}
      <div className="flex gap-2 mb-8">
        {STEPS.map((s, i) => (
          <div key={s} className={`flex items-center gap-2 ${i > 0 ? 'ml-2' : ''}`}>
            {i > 0 && <div className="w-8 h-px bg-border" />}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              step === s ? 'bg-primary text-white' :
              STEPS.indexOf(step) > i ? 'bg-success text-white' :
              'bg-muted text-muted-foreground'
            }`}>
              {i + 1}
            </div>
            <span className="text-sm capitalize hidden sm:inline">{s}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl">
          <h2 className="text-lg font-semibold mb-4">Upload Contacts</h2>
          <div
            className="border-2 border-dashed border-border rounded-lg p-12 text-center cursor-pointer hover:border-primary transition-colors"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) handleFileUpload(e.dataTransfer.files[0]); }}
            onClick={() => { const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv'; input.onchange = (ev) => { const file = (ev.target as HTMLInputElement).files?.[0]; if (file) handleFileUpload(file); }; input.click(); }}
          >
            <p className="text-lg font-medium">Drop CSV file here or click to browse</p>
            <p className="text-muted-foreground mt-2">Accepts .csv files with phone numbers and custom fields</p>
            {csvFile && <p className="text-sm text-primary mt-4">Selected: {csvFile.name}</p>}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Column headers become custom variables you can use in messages (e.g. first_name → {'{first_name}'})
          </p>
        </div>
      )}

      {/* Step 2: Mapping */}
      {step === 'mapping' && parsed && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl space-y-6">
          <h2 className="text-lg font-semibold">Map Columns</h2>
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
          <div>
            <label className="block text-sm font-medium mb-1">Company Column (optional)</label>
            <select value={companyCol} onChange={(e) => setCompanyCol(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background">
              <option value="">None</option>
              {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email Column (optional)</label>
            <select value={emailCol} onChange={(e) => setEmailCol(e.target.value)}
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
            <Button onClick={handleValidate} disabled={!phoneColumn}>Validate & Continue</Button>
          </div>
        </div>
      )}

      {/* Step 3: Details with variable chips */}
      {step === 'details' && validation && (
        <div className="bg-card rounded-xl border border-border p-6 space-y-6 max-w-3xl">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Campaign Details</h2>
            <div className="text-sm text-muted-foreground">
              <span className="text-green-600 font-medium">{validation.totalValid.toLocaleString()}</span> valid contacts
              {validation.totalDuplicates > 0 && <span className="ml-2">({validation.totalDuplicates} dupes removed)</span>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Campaign Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="January Outreach" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">From Phone Number</label>
              {loadingNumbers ? (
                <div className="w-full border border-border rounded-lg px-4 py-2 bg-background text-muted-foreground text-sm">Loading Sendillo numbers...</div>
              ) : sendilloNumbers.length > 0 ? (
                <select value={fromNumber} onChange={(e) => setFromNumber(e.target.value)}
                  className="w-full border border-border rounded-lg px-4 py-2 bg-background">
                  <option value="">Select number...</option>
                  {sendilloNumbers.map((n) => (
                    <option key={n.number} value={n.number}>{n.number} ({n.status})</option>
                  ))}
                </select>
              ) : (
                <input type="text" value={fromNumber} onChange={(e) => setFromNumber(e.target.value)}
                  className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="+1XXXXXXXXXX" />
              )}
              <p className="text-xs text-muted-foreground mt-1">Sendillo purchased number</p>
            </div>
          </div>

          {/* Variable chips */}
          {availableVariables.length > 0 && (
            <div className="bg-muted/50 rounded-lg p-4">
              <p className="text-sm font-medium mb-2">Custom Variables <span className="text-muted-foreground font-normal">— drag into messages or click to insert</span></p>
              <div className="flex flex-wrap gap-2">
                {availableVariables.map(v => (
                  <span
                    key={v}
                    draggable
                    onDragStart={(e) => handleDragStart(e, v)}
                    onClick={() => insertVariable(v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary/10 text-primary text-sm font-mono rounded-lg cursor-grab active:cursor-grabbing hover:bg-primary/20 transition-colors select-none border border-primary/20"
                  >
                    <svg className="w-3 h-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                    </svg>
                    {v}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Morning Message</label>
              <textarea
                ref={morningRef}
                value={morningMessage}
                onChange={(e) => setMorningMessage(e.target.value)}
                onFocus={() => setActiveTextarea('morning')}
                onDragOver={(e) => { e.preventDefault(); setActiveTextarea('morning'); }}
                onDrop={(e) => handleDrop(e, 'morning')}
                rows={5}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background font-mono text-sm"
                placeholder="Hi {first_name}, your business has been..."
              />
              <p className="text-xs text-muted-foreground mt-1">{morningMessage.length} chars</p>
              {morningMessage.includes('{') && (
                <div className="mt-2 p-2 bg-muted/50 rounded text-xs">
                  <p className="font-medium text-muted-foreground mb-1">Preview (row 1):</p>
                  <p>{renderMessagePreview(morningMessage)}</p>
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Evening Message</label>
              <textarea
                ref={eveningRef}
                value={eveningMessage}
                onChange={(e) => setEveningMessage(e.target.value)}
                onFocus={() => setActiveTextarea('evening')}
                onDragOver={(e) => { e.preventDefault(); setActiveTextarea('evening'); }}
                onDrop={(e) => handleDrop(e, 'evening')}
                rows={5}
                className="w-full border border-border rounded-lg px-4 py-2 bg-background font-mono text-sm"
                placeholder="Following up, {first_name}..."
              />
              <p className="text-xs text-muted-foreground mt-1">{eveningMessage.length} chars</p>
              {eveningMessage.includes('{') && (
                <div className="mt-2 p-2 bg-muted/50 rounded text-xs">
                  <p className="font-medium text-muted-foreground mb-1">Preview (row 1):</p>
                  <p>{renderMessagePreview(eveningMessage)}</p>
                </div>
              )}
            </div>
          </div>

          {/* Schedule */}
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

          {/* Advanced */}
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

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('mapping')}>Back</Button>
            <Button onClick={() => setStep('preview')} disabled={!name || !morningMessage || !eveningMessage || !fromNumber}>
              Next: Preview
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Preview */}
      {step === 'preview' && validation && (
        <div className="bg-card rounded-xl border border-border p-6 max-w-2xl space-y-6">
          <h2 className="text-lg font-semibold">Message Preview</h2>
          <p className="text-sm text-muted-foreground">How messages will look with real contact data (using row 1)</p>
          <div className="space-y-4">
            <div className="bg-muted rounded-lg p-4">
              <p className="text-xs font-medium text-muted-foreground mb-2">MORNING ({morningTime})</p>
              <p className="text-sm whitespace-pre-wrap">{renderMessagePreview(morningMessage)}</p>
            </div>
            <div className="bg-muted rounded-lg p-4">
              <p className="text-xs font-medium text-muted-foreground mb-2">EVENING ({eveningTime})</p>
              <p className="text-sm whitespace-pre-wrap">{renderMessagePreview(eveningMessage)}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-green-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-green-700">{validation.totalValid.toLocaleString()}</p>
              <p className="text-sm text-green-600">Will receive SMS</p>
            </div>
            <div className="bg-red-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-red-700">{validation.totalInvalid}</p>
              <p className="text-sm text-red-600">Invalid (skipped)</p>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-yellow-700">{validation.totalDuplicates}</p>
              <p className="text-sm text-yellow-600">Duplicates removed</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep('details')}>Back</Button>
            <Button onClick={() => setStep('confirm')}>Review & Create</Button>
          </div>
        </div>
      )}

      {/* Step 5: Confirm */}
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
            <p className="mt-1 whitespace-pre-wrap font-mono text-xs">{morningMessage}</p>
          </div>
          <div className="bg-muted rounded-lg p-3 text-sm">
            <p className="font-medium">Evening message:</p>
            <p className="mt-1 whitespace-pre-wrap font-mono text-xs">{eveningMessage}</p>
          </div>
          {availableVariables.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Variables used will be replaced per contact: {availableVariables.join(', ')}
            </p>
          )}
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
