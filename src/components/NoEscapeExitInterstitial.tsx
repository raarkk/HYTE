import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { unlockStaticAudioContext, triggerStaticCrackleBurst } from '../utils/noEscapeGlitch';

interface NoEscapeExitInterstitialProps {
  username: string;
  onComplete: () => void;
}

export const NoEscapeExitInterstitial: React.FC<NoEscapeExitInterstitialProps> = ({
  username,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState(0);

  const steps = [
    { step: 1, text: 'You may have Escaped', durationMs: 2100 },
    { step: 2, text: 'But you will not last', durationMs: 2400 },
    { step: 3, text: `[${username || 'Guest'}]`, durationMs: 3600 },
  ];

  useEffect(() => {
    unlockStaticAudioContext();
    triggerStaticCrackleBurst('burst');

    let alive = true;
    const t1 = window.setTimeout(() => {
      if (!alive) return;
      triggerStaticCrackleBurst('micro');
      setStepIndex(1);
    }, 2100);

    const t2 = window.setTimeout(() => {
      if (!alive) return;
      triggerStaticCrackleBurst('burst');
      setStepIndex(2);
    }, 4500);

    const t3 = window.setTimeout(() => {
      if (!alive) return;
      onComplete();
    }, 8100);

    return () => {
      alive = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onComplete]);

  const current = steps[stepIndex] || steps[2];

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Escaping No Escape"
      className="fixed inset-0 z-[125] bg-black text-white flex flex-col items-center justify-center p-6 select-none overflow-hidden"
    >
      <div
        className="absolute inset-0 opacity-45 pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(220,38,38,0.06) 0px, rgba(220,38,38,0.06) 1px, rgba(0,0,0,0.72) 1px, rgba(0,0,0,0.72) 3px)',
        }}
      />

      {/* Crimson edge splatters */}
      <svg
        viewBox="0 0 240 160"
        className="no-escape-blood absolute top-0 right-0 w-44 sm:w-64 opacity-85 pointer-events-none"
        fill="none"
      >
        <path d="M232 8 C196 10, 178 36, 188 56 C196 72, 174 88, 198 98 C218 106, 232 76, 232 42 Z" fill="#7f1d1d" />
        <path d="M196 92 L194 152 C194 158, 199 158, 199 152 Z" fill="#b91c1c" />
        <circle cx="142" cy="34" r="5" fill="#dc2626" />
      </svg>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.step}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 text-center max-w-3xl px-4"
        >
          {current.step === 3 ? (
            <div className="overflow-hidden py-5">
              <p
                className="no-escape-blood noescape-red-slow-scroll font-mono text-2xl sm:text-4xl lg:text-5xl font-bold uppercase text-red-600"
                style={{
                  textShadow: '0 0 28px rgba(220,38,38,0.9), 3px 0 rgba(127,29,29,0.95)',
                }}
              >
                {current.text}
              </p>
            </div>
          ) : (
            <p
              className={`font-mono text-xl sm:text-3xl lg:text-4xl font-bold tracking-[0.16em] uppercase ${
                current.step === 2 ? 'text-red-400' : 'text-zinc-100'
              }`}
              style={{
                textShadow: '3px 0 rgba(220,38,38,0.8), -2px 0 rgba(255,255,255,0.65)',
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
