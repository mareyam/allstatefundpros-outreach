'use client';

import { useEffect, useState, useRef } from 'react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import type { VoiceCallList } from '@/lib/types';

interface ListContact {
  id: string;
  phone: string;
  name: string | null;
  status: string;
  created_at: string;
}

export default function CallingListsPage() {
  const [lists, setLists] = useState<VoiceCallList[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [showDialSingle, setShowDialSingle] = useState(false);
  const [selectedList, setSelectedList] = useState<VoiceCallList | null>(null);
  const [contacts, setContacts] = useState<ListContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  const [name, setName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [creating, setCreating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [contactPhone, setContactPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [addingContact, setAddingContact] = useState(false);

  const [dialPhone, setDialPhone] = useState('');
  const [dialName, setDialName] = useState('');
  const [dialing, setDialing] = useState(false);
  const [dialResult, setDialResult] = useState<string | null>(null);

  async function load() {
    try {
      const res = await fetch('/api/voice/lists');
      if (res.ok) setLists(await res.json());
    } catch { /* */ }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function loadContacts(listId: string) {
    setLoadingContacts(true);
    try {
      const res = await fetch(`/api/voice/lists?contacts=${listId}`);
      if (res.ok) setContacts(await res.json());
    } catch { /* */ }
    finally { setLoadingContacts(false); }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      setCsvText(evt.target?.result as string);
    };
    reader.readAsText(file);
  }

  async function handleCreate() {
    setCreating(true);
    try {
      const res = await fetch('/api/voice/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, csvText }),
      });
      if (res.ok) {
        setShowCreate(false);
        setName('');
        setCsvText('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        await load();
      }
    } catch { /* */ }
    finally { setCreating(false); }
  }

  async function handleAddContact() {
    if (!selectedList || !contactPhone) return;
    setAddingContact(true);
    try {
      const res = await fetch('/api/voice/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addContact: true,
          listId: selectedList.id,
          phone: contactPhone,
          name: contactName || null,
        }),
      });
      if (res.ok) {
        setContactPhone('');
        setContactName('');
        setShowAddContact(false);
        await loadContacts(selectedList.id);
        await load();
      }
    } catch { /* */ }
    finally { setAddingContact(false); }
  }

  async function handleDialSingle() {
    if (!dialPhone) return;
    setDialing(true);
    setDialResult(null);
    try {
      const res = await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: dialPhone, name: dialName || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setDialResult(`Call initiated — Status: ${data.callStatus || 'queued'}`);
        setDialPhone('');
        setDialName('');
      } else {
        setDialResult(`Error: ${data.error || 'Call failed'}`);
      }
    } catch {
      setDialResult('Error: Network error');
    }
    finally { setDialing(false); }
  }

  async function handleCall(phone: string, contactId: string) {
    if (!selectedList) return;
    try {
      await fetch('/api/voice/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: selectedList.id, contactId, phone }),
      });
      await loadContacts(selectedList.id);
    } catch { /* */ }
  }

  function selectList(list: VoiceCallList) {
    setSelectedList(list);
    loadContacts(list.id);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">Calling Lists</h1>
          <p className="text-muted-foreground mt-1">Manage your Voice AI calling lists</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => { setShowDialSingle(!showDialSingle); setDialResult(null); }}>
            Dial Number
          </Button>
          {selectedList && (
            <Button variant="outline" onClick={() => setShowAddContact(!showAddContact)}>+ Add Contact</Button>
          )}
          <Button onClick={() => setShowCreate(!showCreate)}>+ New List</Button>
        </div>
      </div>

      {/* Dial Single Number */}
      {showDialSingle && (
        <div className="bg-card rounded-xl border border-border p-6 mb-6 max-w-lg space-y-4">
          <h2 className="text-lg font-semibold">Dial a Single Number</h2>
          <div>
            <label className="block text-sm font-medium mb-1">Phone Number</label>
            <input type="tel" value={dialPhone} onChange={(e) => setDialPhone(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="+12125551234" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Name (optional)</label>
            <input type="text" value={dialName} onChange={(e) => setDialName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="John Smith" />
          </div>
          {dialResult && (
            <div className={`text-sm px-3 py-2 rounded-lg ${dialResult.startsWith('Error') ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'}`}>
              {dialResult}
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setShowDialSingle(false); setDialResult(null); }}>Cancel</Button>
            <Button onClick={handleDialSingle} disabled={dialing || !dialPhone}>
              {dialing ? 'Calling...' : 'Call Now'}
            </Button>
          </div>
        </div>
      )}

      {/* Add Contact Form */}
      {showAddContact && selectedList && (
        <div className="bg-card rounded-xl border border-border p-6 mb-6 max-w-lg space-y-4">
          <h2 className="text-lg font-semibold">Add Contact to &ldquo;{selectedList.name}&rdquo;</h2>
          <div>
            <label className="block text-sm font-medium mb-1">Phone Number</label>
            <input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="+12125551234" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Name (optional)</label>
            <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="John Smith" />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowAddContact(false)}>Cancel</Button>
            <Button onClick={handleAddContact} disabled={addingContact || !contactPhone}>
              {addingContact ? 'Adding...' : 'Add Contact'}
            </Button>
          </div>
        </div>
      )}

      {/* Create List Form */}
      {showCreate && (
        <div className="bg-card rounded-xl border border-border p-6 mb-6 max-w-2xl space-y-4">
          <h2 className="text-lg font-semibold">Create Calling List</h2>
          <div>
            <label className="block text-sm font-medium mb-1">List Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background" placeholder="e.g. December Leads" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Upload CSV</label>
            <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileUpload}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background text-sm file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-sm file:bg-primary/20 file:text-primary cursor-pointer" />
            <p className="text-xs text-muted-foreground mt-1">CSV should have columns: phone, name</p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Or paste contacts (CSV format)</label>
            <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} rows={4}
              className="w-full border border-border rounded-lg px-4 py-2 bg-background font-mono text-sm"
              placeholder={"phone,name\n+12125551234,John Smith\n+12125555678,Jane Doe"} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating || !name}>
              {creating ? 'Creating...' : 'Create List'}
            </Button>
          </div>
        </div>
      )}

      {/* Lists Table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden mb-6">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">List Name</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Progress</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Created</th>
              <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">Loading...</td></tr>
            ) : lists.length === 0 ? (
              <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">No calling lists yet.</td></tr>
            ) : (
              lists.map((list) => (
                <tr key={list.id}
                  className={`border-b border-border cursor-pointer transition-colors ${selectedList?.id === list.id ? 'bg-primary/5' : 'hover:bg-muted/30'}`}
                  onClick={() => selectList(list)}
                >
                  <td className="px-6 py-4 font-medium">{list.name}</td>
                  <td className="px-6 py-4">
                    <Badge variant={list.status === 'active' ? 'success' : list.status === 'paused' ? 'warning' : 'primary'}>
                      {list.status}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-sm">{list.completed_calls} / {list.total_contacts}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{new Date(list.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4">
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); selectList(list); }}>
                      View
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Contacts Table for Selected List */}
      {selectedList && (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <h2 className="text-lg font-semibold">Contacts in &ldquo;{selectedList.name}&rdquo;</h2>
            <span className="text-sm text-muted-foreground">{contacts.length} contacts</span>
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Phone</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Name</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Status</th>
                <th className="text-left px-6 py-3 text-sm font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {loadingContacts ? (
                <tr><td colSpan={4} className="px-6 py-8 text-center text-muted-foreground">Loading contacts...</td></tr>
              ) : contacts.length === 0 ? (
                <tr><td colSpan={4} className="px-6 py-8 text-center text-muted-foreground">No contacts in this list.</td></tr>
              ) : (
                contacts.map((contact) => (
                  <tr key={contact.id} className="border-b border-border hover:bg-muted/30">
                    <td className="px-6 py-3 font-mono text-sm">{contact.phone}</td>
                    <td className="px-6 py-3 text-sm">{contact.name || '—'}</td>
                    <td className="px-6 py-3">
                      <Badge variant={contact.status === 'completed' ? 'success' : contact.status === 'pending' ? 'primary' : 'warning'}>
                        {contact.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-3">
                      <Button size="sm" onClick={() => handleCall(contact.phone, contact.id)} disabled={contact.status === 'completed'}>
                        Call
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
