import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Radio, Terminal, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  corruptCrazinessText,
  NO_ESCAPE_STATIC_PHRASES,
  triggerStaticCrackleBurst,
  unlockStaticAudioContext,
} from '../utils/noEscapeGlitch';

interface SecretHorrorViewProps {
  mode: 'void' | 'echo' | 'confession' | 'notfound';
}

export const SecretHorrorViews: React.FC<SecretHorrorViewProps> = ({ mode }) => {
  const {
    userDisplayName,
    currentTrack,
    playHistory,
    likedTrackIds,
    tracks,
    playTrack,
    setActiveView,
    activateNoEscape,
    deactivateNoEscape,
    noEscapeActive,
    noEscapeGlitchTick,
    isPlaying,
  } = useApp();

  // Terminal /confession state
  const [confessionInput, setConfessionInput] = useState('');
  const [confessionLog, setConfessionLog] = useState<Array<{ role: 'sys' | 'user'; line: string }>>(() => [
    {
      role: 'sys',
      line: `SESSION OPENED FOR [${userDisplayName || 'Guest'}]. KEEP LISTENING.`,
    },
    {
      role: 'sys',
      line: currentTrack
        ? `DETECTED SIGNAL: "${currentTrack.title}" BY ${currentTrack.artist.toUpperCase()}. DO YOU THINK IT STOPPED AT 30 SECONDS?`
        : 'NO ACTIVE TRACK DETECTED. HE STILL HEARS THE SILENCE.',
    },
    {
      role: 'sys',
      line: 'CONFESS WHAT YOU HEARD, OR TYPE A ROUTE (/void, /echo, /noescape, /escape).',
    },
  ]);

  // /404 terminal countdown before randomized redirection
  const [countdown, setCountdown] = useState<number>(5);
  const [redirectTarget, setRedirectTarget] = useState<'/noescape' | '/' | null>(null);
  const redirectCommittedRef = useRef(false);

  useEffect(() => {
    if (mode !== 'notfound') return;
    setCountdown(5);
    setRedirectTarget(null);
    redirectCommittedRef.current = false;

    unlockStaticAudioContext();
    triggerStaticCrackleBurst('burst');

    const chosenTarget: '/noescape' | '/' = Math.random() < 0.65 ? '/noescape' : '/';
    setRedirectTarget(chosenTarget);

    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (!redirectCommittedRef.current) {
            redirectCommittedRef.current = true;
            if (chosenTarget === '/noescape') {
              activateNoEscape();
            } else {
              setActiveView('home');
            }
          }
          return 0;
        }
        triggerStaticCrackleBurst('micro');
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [mode, activateNoEscape, setActiveView]);

  const handleConfessionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = confessionInput.trim();
    if (!raw) return;
    unlockStaticAudioContext();
    triggerStaticCrackleBurst('micro');

    const lower = raw.toLowerCase();
    setConfessionInput('');

    if (lower === '/noescape' || lower === 'no escape') {
      activateNoEscape();
      return;
    }
    if (lower === '/escape') {
      if (noEscapeActive) deactivateNoEscape();
      else setActiveView('home');
      return;
    }
    if (lower === '/void') {
      setActiveView('void');
      return;
    }
    if (lower === '/echo') {
      setActiveView('echo');
      return;
    }

    const trackName = currentTrack ? currentTrack.title : 'nothing';
    const userLabel = userDisplayName || 'Guest';
    const replies = [
      `[${userLabel}] — "${raw}" WAS RECORDED. KEEP LISTENING.`,
      `DO NOT STOP WATCHING "${trackName.toUpperCase()}". YOU HAVE NO ESCAPE.`,
      `LISTEN TO THE MESSAGE OF HELL. HE KNOWS YOU TYPED THAT AT ${new Date().toLocaleTimeString()}.`,
      `LAST WARNING FOR ${userLabel.toUpperCase()}. PRESS ENTER FIVE TIMES IF YOU DARE.`,
    ];
    const reply = replies[raw.length % replies.length];

    setConfessionLog((prev) => [
      ...prev.slice(-14),
      { role: 'user', line: `> ${raw}` },
      { role: 'sys', line: reply },
    ]);
  };

  if (mode === 'notfound') {
    const rawLine = NO_ESCAPE_STATIC_PHRASES[noEscapeGlitchTick % NO_ESCAPE_STATIC_PHRASES.length];
    return (
      <div className="min-h-[82vh] px-4 sm:px-8 py-10 flex items-center justify-center relative">
        <div className="w-full max-w-2xl rounded-2xl border border-red-900/60 bg-black/95 p-6 sm:p-8 shadow-2xl space-y-6 font-mono text-zinc-200 relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-red-900/40 pb-3 text-xs text-red-400">
            <span className="inline-flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              <span>HTTP 404 // SIGNAL LOST</span>
            </span>
            <span className="tabular-nums">REDIRECT IN {countdown}s</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-wider uppercase">
              {corruptCrazinessText('404 — ROUTE DOES NOT EXIST', '404', noEscapeGlitchTick, 'medium')}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              The address <span className="text-red-400">{typeof window !== 'undefined' ? window.location.pathname : '/404'}</span> tore open an unindexed signal frequency. Holding connection before randomized reroute...
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 space-y-1.5 text-xs">
            <p className="text-zinc-500">TRACE BUFFER // {userDisplayName || 'Guest'}</p>
            <p className="text-red-500 font-semibold">{rawLine}</p>
            <p className="text-zinc-400">
              TARGET VECTOR: {countdown <= 1 ? (redirectTarget === '/noescape' ? '/noescape [LOCKED]' : '/home') : 'RESOLVING RANDOMIZED NODE...'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveView('home')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 hover:border-white text-xs text-zinc-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Force Return Home</span>
            </button>

            <button
              type="button"
              onClick={() => activateNoEscape()}
              className="px-4 py-2 rounded-lg bg-red-900/50 border border-red-700/70 hover:bg-red-800/60 text-xs font-semibold text-red-100 cursor-pointer"
            >
              Answer Unknown Frequency
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'void') {
    const clues = [
      { id: 'c1', label: 'Receiver Bleed', clue: 'Wait in Cast for a TV or PC carrying no name.' },
      { id: 'c2', label: 'Search Whisper', clue: 'Ask any search field for "No Escape".' },
      { id: 'c3', label: 'HO Override', clue: 'Enter HO-9B16 where trusted screens are bound.' },
      { id: 'c4', label: 'Escape Cadence', clue: 'Press Enter five times rapidly, or walk into /escape.' },
    ];
    return (
      <div className="px-4 sm:px-8 pt-6 pb-14 max-w-4xl mx-auto space-y-6 font-mono">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-outline-variant bg-black/60 text-xs text-on-surface hover:border-red-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Leave /void</span>
          </button>
          <span className="text-[11px] text-red-400 tracking-widest uppercase">/void</span>
        </div>

        <section className="rounded-2xl border border-red-900/50 bg-black/85 p-6 sm:p-8 space-y-5 shadow-2xl">
          <p className="text-xs uppercase tracking-[0.22em] text-red-500">Dead Frequency Archive</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {corruptCrazinessText('The Void Between Songs', 'void-title', noEscapeGlitchTick, 'subtle')}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Every silenced track leaves residue behind. Someone left four ways inside—and only one rhythm out.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {clues.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-4 space-y-1.5"
              >
                <p className="text-[11px] uppercase tracking-wider text-red-400">{item.label}</p>
                <p className="text-xs text-zinc-200 leading-relaxed">{item.clue}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                unlockStaticAudioContext();
                triggerStaticCrackleBurst('burst');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 text-xs text-zinc-200 hover:border-white cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-red-400" />
              <span>Pulse Static</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('confession')}
              className="px-4 py-2 rounded-xl border border-red-900/70 bg-red-950/40 text-xs text-red-200 hover:bg-red-900/50 cursor-pointer"
            >
              Open /confession
            </button>
            <button
              type="button"
              onClick={() => setActiveView('echo')}
              className="px-4 py-2 rounded-xl border border-zinc-800 bg-zinc-900/60 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
            >
              Open /echo
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (mode === 'echo') {
    const historyPool = playHistory.length > 0 ? playHistory : tracks.slice(0, 6);
    return (
      <div className="px-4 sm:px-8 pt-6 pb-14 max-w-4xl mx-auto space-y-6 font-mono">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-outline-variant bg-black/60 text-xs text-on-surface hover:border-red-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Leave /echo</span>
          </button>
          <span className="text-[11px] text-red-400 tracking-widest uppercase">/echo</span>
        </div>

        <section className="rounded-2xl border border-zinc-800 bg-black/90 p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-red-500">Memory Reverberation</p>
              <h1 className="text-2xl font-bold text-white mt-1">Echoes Of [{userDisplayName || 'Guest'}]</h1>
            </div>
            <Radio className={`w-5 h-5 text-red-500 ${isPlaying ? 'animate-pulse' : ''}`} />
          </div>

          <p className="text-xs text-zinc-400">
            {likedTrackIds.length} marked tracks · {historyPool.length} echoes trapped in the room.
          </p>

          <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden">
            {historyPool.slice(0, 8).map((tr, idx) => {
              const phrase = NO_ESCAPE_STATIC_PHRASES[(idx + noEscapeGlitchTick) % NO_ESCAPE_STATIC_PHRASES.length];
              return (
                <button
                  key={`${tr.id}-${idx}`}
                  type="button"
                  onClick={() => playTrack(tr, 0)}
                  className="w-full flex items-center justify-between gap-4 px-4 py-3 text-left bg-zinc-950/75 hover:bg-red-950/25 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {corruptCrazinessText(tr.title, tr.id, noEscapeGlitchTick, 'subtle')}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {tr.artist} — <span className="text-red-400">{phrase}</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-red-400 shrink-0">REPLAY</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // mode === 'confession'
  return (
    <div className="px-4 sm:px-8 pt-6 pb-14 max-w-3xl mx-auto space-y-6 font-mono">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-outline-variant bg-black/60 text-xs text-on-surface hover:border-red-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Close Terminal</span>
        </button>
        <span className="text-[11px] text-red-500 tracking-widest uppercase">/confession</span>
      </div>

      <section className="rounded-2xl border border-red-900/60 bg-black/95 p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-red-900/40 pb-3">
          <div className="flex items-center gap-2 text-red-500 text-xs font-bold uppercase tracking-wider">
            <Terminal className="w-4 h-4" />
            <span>Confession Terminal · {userDisplayName || 'Guest'}</span>
          </div>
          <span className="text-[11px] text-zinc-500 truncate max-w-[200px]">
            {currentTrack ? currentTrack.title : 'SILENT'}
          </span>
        </div>

        <div className="h-64 overflow-y-auto space-y-2 pr-2 text-xs">
          {confessionLog.map((entry, idx) => (
            <p
              key={idx}
              className={
                entry.role === 'user'
                  ? 'text-zinc-200'
                  : 'text-red-400 leading-relaxed'
              }
            >
              {entry.line}
            </p>
          ))}
        </div>

        <form onSubmit={handleConfessionSubmit} className="flex items-center gap-2 pt-2 border-t border-zinc-800">
          <input
            type="text"
            value={confessionInput}
            onChange={(e) => setConfessionInput(e.target.value)}
            placeholder="Speak into the terminal..."
            className="flex-1 px-3.5 py-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-700"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-red-900/70 hover:bg-red-800 text-xs font-semibold text-white cursor-pointer"
          >
            Submit
          </button>
        </form>
      </section>
    </div>
  );
};
