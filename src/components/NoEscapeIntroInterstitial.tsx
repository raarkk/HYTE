import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { unlockStaticAudioContext, triggerStaticCrackleBurst } from '../utils/noEscapeGlitch';

const INTRO_STEPS = [
  { step: 1, text: '[Fool]', durationMs: 2100 },
  { step: 2, text: '[You have entered the realm of Hell itself.]', durationMs: 2700 },
  { step: 3, text: '[Enjoy while you last]', durationMs: 3600 },
];

export const NoEscapeIntroInterstitial: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    unlockStaticAudioContext();
    triggerStaticCrackleBurst('burst');

    let alive = true;
    const t1 = window.setTimeout(() => {
      if (!alive) return;
      triggerStaticCrackleBurst('micro');
      setIndex(1);
    }, INTRO_STEPS[0].durationMs);

    const t2 = window.setTimeout(() => {
      if (!alive) return;
      triggerStaticCrackleBurst('burst');
      setIndex(2);
    }, INTRO_STEPS[0].durationMs + INTRO_STEPS[1].durationMs);

    const t3 = window.setTimeout(() => {
      if (!alive) return;
      triggerStaticCrackleBurst('burst');
      onComplete();
    }, INTRO_STEPS[0].durationMs + INTRO_STEPS[1].durationMs + INTRO_STEPS[2].durationMs);

    return () => {
      alive = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onComplete]);

  const current = INTRO_STEPS[index] || INTRO_STEPS[2];

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Entering No Escape"
      className="fixed inset-0 z-[120] bg-black text-white flex flex-col items-center justify-center p-6 select-none overflow-hidden"
    >
      {/* Scanlines */}
      <div
        className="absolute inset-0 opacity-50 pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, rgba(0,0,0,0.65) 1px, rgba(0,0,0,0.65) 3px)',
        }}
      />

      {/* Crimson Blood Splatters */}
      <svg
        viewBox="0 0 260 200"
        className="no-escape-blood absolute -top-2 -left-2 w-48 sm:w-72 opacity-90 pointer-events-none"
        fill="none"
      >
        <path d="M8 8 C42 6, 58 34, 48 56 C42 70, 62 84, 42 98 C25 110, 6 82, 8 44 Z" fill="#7f1d1d" />
        <path d="M40 94 L42 178 C42 186, 36 186, 36 178 L35 94 Z" fill="#b91c1c" />
        <path d="M82 28 L85 118 C85 124, 80 124, 80 118 Z" fill="#991b1b" />
        <circle cx="128" cy="36" r="6" fill="#dc2626" />
        <circle cx="152" cy="58" r="3.5" fill="#991b1b" />
      </svg>

      <svg
        viewBox="0 0 280 200"
        className="no-escape-blood absolute -bottom-2 -right-2 w-52 sm:w-80 opacity-85 pointer-events-none"
        fill="none"
      >
        <path d="M268 192 C230 198, 198 172, 208 144 C215 124, 178 116, 196 94 C214 74, 250 96, 268 140 Z" fill="#7f1d1d" />
        <path d="M168 176 C146 188, 126 174, 140 158 C154 142, 180 160, 168 176 Z" fill="#b91c1c" />
        <circle cx="108" cy="176" r="5" fill="#dc2626" />
        <circle cx="176" cy="76" r="4" fill="#991b1b" />
      </svg>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.step}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 text-center max-w-3xl px-4 space-y-5"
        >
          {current.step === 3 ? (
            <div className="overflow-hidden py-4">
              <p
                className="no-escape-blood noescape-red-slow-scroll font-mono text-2xl sm:text-4xl lg:text-5xl font-bold uppercase text-red-600"
                style={{
                  textShadow: '0 0 26px rgba(220,38,38,0.85), 3px 0 rgba(127,29,29,0.9)',
                }}
              >
                {current.text}
              </p>
            </div>
          ) : (
            <p
              className="font-mono text-xl sm:text-3xl lg:text-4xl font-bold tracking-[0.16em] uppercase text-zinc-100"
              style={{
                textShadow: '3px 0 rgba(220,38,38,0.75), -3px 0 rgba(255,255,255,0.75)',
              }}
            >
              {current.text}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
