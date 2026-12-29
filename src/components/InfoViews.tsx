import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cpu,
  Eye,
  FileCheck2,
  ShieldCheck,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { AppRoute, UserRole } from '../types/khelvexa';

export function HowItWorksView({
  onCreateProfile,
  onSwitchRoleAndOpenDashboard,
}: {
  onCreateProfile: () => void;
  onSwitchRoleAndOpenDashboard: (role: UserRole) => void;
}) {
  const steps = [
    {
      num: '01.',
      title: 'Create Your Athlete Identity',
      desc: 'Select from 20 athletics track, field, and distance disciplines, add your club, age group, personal bests, and trial availability.',
      Icon: UserCheck,
    },
    {
      num: '02.',
      title: 'Track Verified Performance Metrics',
      desc: 'Log electronic sprint timings, jump runway marks, throw distances, and training blocks over time.',
      Icon: TrendingUp,
    },
    {
      num: '03.',
      title: 'AI-Assisted Certificate Verification',
      desc: 'Upload official district, state, or national certificates. Khelvexa cross-checks federation seals, dates, and issuing codes.',
      Icon: Cpu,
    },
    {
      num: '04.',
      title: 'Get Discovered & Compete',
      desc: 'Apply in one click to verified trials across India while scouts shortlist profiles based on proven metrics.',
      Icon: Calendar,
    },
  ];

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-24 md:pb-16 space-y-14">
      <div className="max-w-3xl">
        <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
          PLATFORM ARCHITECTURE
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
          HOW KHELVEXA CONNECTS GRASSROOTS EFFORT TO REAL OPPORTUNITY
        </h1>
        <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] mt-3 leading-relaxed">
          Athletes are the core community of Khelvexa. Scouts, event organisers, and verification
          administrators operate in dedicated supporting workflows that keep every opportunity
          transparent and merit-driven.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {steps.map(({ num, title, desc, Icon }) => (
          <div
            key={num}
            className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-5">
                <span className="font-mono-tabular text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                  {num}
                </span>
                <div className="w-10 h-10 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-center">
                  <Icon className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32]" />
                </div>
              </div>
              <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">{title}</h2>
              <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] mt-2 leading-relaxed">
                {desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Role Ecosystem Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div className="text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
            PRIMARY COMMUNITY · ATHLETES
          </div>
          <h3 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
            Own Your Career Record
          </h3>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
            Control privacy settings, maintain your Certificates Vault, and submit one-click
            applications to state championships and combines.
          </p>
          <button
            type="button"
            onClick={onCreateProfile}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
          >
            Create Athlete Profile
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div className="text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
            SUPPORTING ROLE · SCOUTS
          </div>
          <h3 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
            Merit-Based Talent Discovery
          </h3>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
            Search athletes by verified personal bests, shortlist prospects across districts, and
            send official trial invitations with transparent audit logs.
          </p>
          <button
            type="button"
            onClick={() => onSwitchRoleAndOpenDashboard('scout')}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
          >
            <Eye className="w-3.5 h-3.5" />
            Open Scout Workspace
          </button>
        </div>

        <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4">
          <div className="text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32]">
            SUPPORTING ROLE · EVENT ORGANISERS
          </div>
          <h3 className="text-xl font-bold text-[#111615] dark:text-[#F5F7F4]">
            Verified Event Publishing
          </h3>
          <p className="text-sm text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
            Publish district meets, open combines, and national trials with structured athlete
            rosters and automated eligibility checks.
          </p>
          <button
            type="button"
            onClick={() => onSwitchRoleAndOpenDashboard('organiser')}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#4A6B00] dark:text-[#C6FF32] hover:underline"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Open Organiser Workspace
          </button>
        </div>
      </div>
    </div>
  );
}

export function AboutView({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleType, setRoleType] = useState('Athlete');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@') || !message.trim()) {
      setErrorMsg('Please enter your name, a valid email address, and your message.');
      return;
    }
    setErrorMsg('');
    setSubmitted(true);
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-24 md:pb-16">
      <div className="grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32]">
            ABOUT KHELVEXA
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            EVERY ATHLETE DESERVES TO BE DISCOVERED.
          </h1>
          <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] leading-relaxed">
            Across India, thousands of dedicated athletes compete in district and state tournaments
            without a unified digital record of their progression. Khelvexa was built to give every
            competitor—from district cinder grounds to Bengaluru synthetic tracks—a verifiable digital
            sports identity.
          </p>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
              <ShieldCheck className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
              <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                Verified Merit First
              </h2>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1 leading-relaxed">
                AI-assisted document checks and federation codes prevent inflated claims and give
                scouts confidence in every profile.
              </p>
            </div>
            <div className="p-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E]">
              <UserCheck className="w-5 h-5 text-[#4A6B00] dark:text-[#C6FF32] mb-2" />
              <h2 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                Athlete-Owned Privacy
              </h2>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1 leading-relaxed">
                Athletes decide which contact details and certificates are visible to verified
                scouts and tournament organisers.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="px-4 py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold"
            >
              Explore Athlete Directory
            </button>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="px-4 py-2.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4]"
            >
              Browse Sporting Events
            </button>
          </div>
        </div>

        {/* Contact / Academy Partnership Form */}
        <div className="lg:col-span-5 rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6">
          <h2 className="text-lg font-bold text-[#111615] dark:text-[#F5F7F4]">
            Connect With Khelvexa Support &amp; Partnerships
          </h2>
          <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1] mt-1">
            Questions about academy onboarding, federation verification, or event hosting?
          </p>

          {submitted ? (
            <div className="mt-6 p-5 rounded-xl border border-[#4A6B00] dark:border-[#C6FF32] bg-[#F6F8F5] dark:bg-[#101719] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#4A6B00] dark:text-[#C6FF32]">
                <CheckCircle2 className="w-4 h-4" />
                Inquiry Received
              </div>
              <p className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                Thank you, {name}. Our athlete operations team will respond to {email} within 24
                hours.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMessage('');
                }}
                className="text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] underline pt-1"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ananya Deshmukh"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="athlete@example.in"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Your Role
                </label>
                <select
                  value={roleType}
                  onChange={(e) => setRoleType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                >
                  <option value="Athlete">Athlete</option>
                  <option value="Scout / Coach">Scout / Coach</option>
                  <option value="Event Organiser">Event Organiser</option>
                  <option value="Sports Federation">Sports Federation</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] mb-1">
                  Message
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us how we can support your sporting journey..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4]"
                />
              </div>
              {errorMsg && <p className="text-xs font-medium text-red-500">{errorMsg}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide"
              >
                Send Inquiry
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
