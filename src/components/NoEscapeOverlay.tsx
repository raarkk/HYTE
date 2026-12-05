import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import {
  corruptCrazinessText,
  pickNoEscapeStaticPhrase,
} from '../utils/noEscapeGlitch';

export const NoEscapeOverlay: React.FC = () => {
  const { noEscapeActive, noEscapeStaticBurst, noEscapeGlitchTick } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render high-speed monochrome CRT snow ONLY during sudden static burst frames
  useEffect(() => {
    if (!noEscapeActive || !noEscapeStaticBurst) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 240;
    const h = 150;
    canvas.width = w;
    canvas.height = h;

    let rafId = 0;
    const drawNoise = () => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() > 0.52 ? (Math.random() > 0.5 ? 255 : 190) : 8;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = Math.random() > 0.28 ? 175 : 70;
      }
      ctx.putImageData(img, 0, 0);

      const tearCount = 3 + Math.floor(Math.random() * 4);
      for (let t = 0; t < tearCount; t += 1) {
        const y = Math.floor(Math.random() * h);
        const bh = 2 + Math.floor(Math.random() * 10);
        ctx.fillStyle = Math.random() > 0.4 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.8)';
        ctx.fillRect(0, y, w, bh);
      }

      if (Math.random() < 0.65) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.52)';
        ctx.fillRect(
          Math.floor(Math.random() * w * 0.5),
          Math.floor(Math.random() * h),
          Math.floor(45 + Math.random() * 120),
          2
        );
      }

      rafId = requestAnimationFrame(drawNoise);
    };

    drawNoise();
    return () => cancelAnimationFrame(rafId);
  }, [noEscapeActive, noEscapeStaticBurst]);

  if (!noEscapeActive) return null;

  const basePhrase = pickNoEscapeStaticPhrase(noEscapeGlitchTick);
  const flashPhrase = corruptCrazinessText(
    basePhrase,
    'overlay-flash',
    noEscapeGlitchTick,
    'medium'
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden select-none"
    >
      {/* Persistent CRT scanlines & oppressive dark vignette */}
      <div
        className="absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, rgba(0,0,0,0.42) 1px, rgba(0,0,0,0.42) 3px)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, transparent 44%, rgba(0,0,0,0.74) 100%)',
        }}
      />

      {/* Heavy Crimson Blood Splatters Across All Viewport Corners & Edges (pointer-events-none keeps UI clickable) */}
      <svg
        viewBox="0 0 280 240"
        className="no-escape-blood absolute -top-2 -left-2 w-48 sm:w-72 h-auto opacity-88"
        fill="none"
      >
        <path d="M8 6 C46 4, 62 34, 50 58 C44 72, 64 88, 42 104 C22 116, 4 86, 8 48 Z" fill="#7f1d1d" />
        <path d="M58 12 C86 14, 108 32, 92 48 C80 60, 66 42, 52 28 Z" fill="#991b1b" />
        <path d="M38 98 L40 194 C40 202, 34 202, 34 194 L32 98 Z" fill="#b91c1c" />
        <path d="M74 44 L76 138 C76 144, 71 144, 71 138 L70 44 Z" fill="#991b1b" />
        <path d="M124 8 L126 78 C126 83, 122 83, 122 78 Z" fill="#dc2626" opacity="0.82" />
        <circle cx="146" cy="24" r="6" fill="#dc2626" />
        <circle cx="164" cy="48" r="3.5" fill="#991b1b" />
        <circle cx="104" cy="86" r="4.5" fill="#dc2626" />
        <circle cx="20" cy="204" r="4" fill="#b91c1c" />
      </svg>

      <svg
        viewBox="0 0 280 220"
        className="no-escape-blood absolute -top-2 -right-2 w-44 sm:w-68 h-auto opacity-85"
        fill="none"
      >
        <path d="M272 6 C234 4, 212 30, 224 54 C232 68, 204 82, 226 98 C246 112, 272 80, 272 42 Z" fill="#7f1d1d" />
        <path d="M238 92 L240 182 C240 190, 234 190, 234 182 Z" fill="#b91c1c" />
        <path d="M196 14 L194 94 C194 99, 190 99, 190 94 Z" fill="#991b1b" />
        <circle cx="156" cy="30" r="5" fill="#dc2626" />
        <circle cx="178" cy="64" r="3" fill="#b91c1c" />
      </svg>

      <svg
        viewBox="0 0 280 220"
        className="no-escape-blood absolute -bottom-2 -left-2 w-44 sm:w-68 h-auto opacity-85"
        fill="none"
      >
        <path d="M6 214 C44 218, 72 192, 62 164 C54 144, 88 138, 72 118 C54 98, 18 118, 6 164 Z" fill="#7f1d1d" />
        <path d="M98 192 C122 200, 140 184, 126 168 C112 152, 86 172, 98 192 Z" fill="#b91c1c" />
        <circle cx="152" cy="196" r="5" fill="#dc2626" />
        <circle cx="48" cy="96" r="4" fill="#b91c1c" />
      </svg>

      <svg
        viewBox="0 0 280 220"
        className="no-escape-blood absolute -bottom-3 -right-2 w-52 sm:w-80 h-auto opacity-90"
        fill="none"
      >
        <path d="M268 212 C230 216, 198 188, 206 162 C214 142, 176 136, 194 114 C210 94, 248 112, 270 154 Z" fill="#7f1d1d" />
        <path d="M170 190 C148 200, 126 186, 140 170 C154 154, 182 170, 170 190 Z" fill="#b91c1c" />
        <path d="M226 116 L224 44 C224 38, 229 38, 229 44 Z" fill="#991b1b" opacity="0.72" />
        <circle cx="114" cy="196" r="4.5" fill="#dc2626" />
        <circle cx="156" cy="134" r="6" fill="#991b1b" />
        <circle cx="218" cy="84" r="4" fill="#dc2626" />
      </svg>

      {/* Sudden CRT Static Flash Frame with Rewritten Psychological Horror Messages */}
      {noEscapeStaticBurst && (
        <div className="absolute inset-0">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-cover opacity-60 mix-blend-screen"
          />
          <div
            className="absolute left-0 right-0 h-16 bg-white/25 backdrop-invert"
            style={{ top: `${(noEscapeGlitchTick * 23) % 78}%` }}
          />
          <div
            className="no-escape-blood absolute inset-x-6 flex justify-center"
            style={{ top: `${20 + ((noEscapeGlitchTick * 17) % 54)}%` }}
          >
            <p className="font-mono text-sm sm:text-xl font-bold tracking-[0.22em] text-red-500 bg-black/90 px-5 py-2 border border-red-600/80 shadow-[4px_0_0_rgba(220,38,38,0.85),-3px_0_0_rgba(255,255,255,0.8)]">
              {flashPhrase}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
