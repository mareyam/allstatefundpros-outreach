'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const smsItems = [
  { href: '/campaigns', label: 'SMS Campaigns' },
  { href: '/sms/send', label: 'Send SMS' },
  { href: '/sms/history', label: 'History' },
  { href: '/contacts', label: 'Contacts' },
  { href: '/inbox', label: 'SMS Inbox' },
];

const voiceItems = [
  { href: '/voice', label: 'Voice AI Dialer' },
  { href: '/voice/praxis', label: 'Praxis Dialer' },
  { href: '/voice/lists', label: 'Calling Lists' },
  { href: '/voice/history', label: 'Call History' },
  { href: '/voice/guardrails', label: 'Guardrails' },
];

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`w-4 h-4 transition-transform ${open ? 'rotate-90' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const [smsOpen, setSmsOpen] = useState(
    pathname.startsWith('/campaigns') || pathname.startsWith('/contacts') || pathname.startsWith('/inbox') || pathname.startsWith('/sms')
  );
  const [voiceOpen, setVoiceOpen] = useState(
    pathname.startsWith('/voice')
  );

  return (
    <aside className="w-64 min-h-screen bg-sidebar-bg text-sidebar-text flex flex-col">
      <div className="p-6 border-b border-white/10">
        <h1 className="text-xl font-bold text-white">Allstate Fund Pros</h1>
        <p className="text-sm text-sidebar-text/60 mt-1">Outreach Platform</p>
      </div>
      <nav className="flex-1 py-4">
        {/* Overview */}
        <Link
          href="/"
          className={`flex items-center gap-3 px-6 py-3 text-sm transition-colors ${
            pathname === '/'
              ? 'bg-sidebar-active text-white font-medium'
              : 'text-sidebar-text/70 hover:bg-white/5 hover:text-white'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
          Overview
        </Link>

        {/* SMS Dropdown */}
        <button
          onClick={() => setSmsOpen(!smsOpen)}
          className="flex items-center justify-between w-full px-6 py-3 text-sm text-sidebar-text/70 hover:bg-white/5 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-3">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            SMS
          </span>
          <ChevronIcon open={smsOpen} />
        </button>
        {smsOpen && (
          <div className="ml-4">
            {smsItems.map((item) => {
              const isActive = item.href === '/contacts'
                ? pathname === '/contacts' || pathname.startsWith('/contacts/')
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 pl-10 pr-6 py-2.5 text-sm transition-colors ${
                    isActive
                      ? 'bg-sidebar-active text-white font-medium'
                      : 'text-sidebar-text/70 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        {/* Voice Dropdown */}
        <button
          onClick={() => setVoiceOpen(!voiceOpen)}
          className="flex items-center justify-between w-full px-6 py-3 text-sm text-sidebar-text/70 hover:bg-white/5 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-3">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            Voice
          </span>
          <ChevronIcon open={voiceOpen} />
        </button>
        {voiceOpen && (
          <div className="ml-4">
            {voiceItems.map((item) => {
              const isActive = pathname === item.href || (item.href !== '/voice' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 pl-10 pr-6 py-2.5 text-sm transition-colors ${
                    isActive
                      ? 'bg-sidebar-active text-white font-medium'
                      : 'text-sidebar-text/70 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        {/* Settings */}
        <Link
          href="/settings"
          className={`flex items-center gap-3 px-6 py-3 text-sm transition-colors mt-2 ${
            pathname === '/settings'
              ? 'bg-sidebar-active text-white font-medium'
              : 'text-sidebar-text/70 hover:bg-white/5 hover:text-white'
          }`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Settings
        </Link>
      </nav>
      <div className="p-4 border-t border-white/10 text-xs text-sidebar-text/40">
        v1.0.0
      </div>
    </aside>
  );
}
