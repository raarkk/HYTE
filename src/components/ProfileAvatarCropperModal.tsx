import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, ImagePlus, Move, RotateCcw, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useApp } from '../context/AppContext';

const CROP_DIAMETER = 240;
const OUTPUT_SIZE = 256;

export const ProfileAvatarCropperModal: React.FC = () => {
  const { showAvatarModal, setShowAvatarModal, profileAvatarUrl, setProfileAvatarUrl } = useApp();

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const cleanupObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!showAvatarModal) {
      cleanupObjectUrl();
      setSourceUrl(null);
      setImgDims(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setErrorMsg(null);
      setSaving(false);
    }
    return () => cleanupObjectUrl();
  }, [showAvatarModal, cleanupObjectUrl]);

  const clampOffset = useCallback(
    (rawX: number, rawY: number, z: number, dims: { w: number; h: number } | null) => {
      if (!dims) return { x: 0, y: 0 };
      const baseScale = Math.max(CROP_DIAMETER / dims.w, CROP_DIAMETER / dims.h);
      const dispW = dims.w * baseScale * z;
      const dispH = dims.h * baseScale * z;
      const maxX = Math.max(0, (dispW - CROP_DIAMETER) / 2);
      const maxY = Math.max(0, (dispH - CROP_DIAMETER) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, rawX)),
        y: Math.max(-maxY, Math.min(maxY, rawY)),
      };
    },
    []
  );

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose an image file (JPG, PNG, WEBP, GIF).');
      return;
    }
    setErrorMsg(null);
    cleanupObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setSourceUrl(url);
    setImgDims(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZ = Math.max(1, Math.min(3.5, nextZoom));
    setZoom(clampedZ);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ, imgDims));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgDims) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || !imgDims) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom, imgDims)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSave = async () => {
    if (!imgRef.current || !imgDims) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const baseScale = Math.max(CROP_DIAMETER / imgDims.w, CROP_DIAMETER / imgDims.h);
      const dispW = imgDims.w * baseScale * zoom;
      const dispH = imgDims.h * baseScale * zoom;
      const ratio = OUTPUT_SIZE / CROP_DIAMETER;

      const drawW = dispW * ratio;
      const drawH = dispH * ratio;
      const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      await setProfileAvatarUrl(dataUrl);
      setShowAvatarModal(false);
    } catch {
      setErrorMsg('Could not process that image. Please try another photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    await setProfileAvatarUrl(null);
    setSaving(false);
    setShowAvatarModal(false);
  };

  const baseScale = imgDims ? Math.max(CROP_DIAMETER / imgDims.w, CROP_DIAMETER / imgDims.h) : 1;
  const dispW = imgDims ? imgDims.w * baseScale * zoom : CROP_DIAMETER;
  const dispH = imgDims ? imgDims.h * baseScale * zoom : CROP_DIAMETER;

  return (
    <AnimatePresence>
      {showAvatarModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowAvatarModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl glass-panel border border-outline-variant p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-on-surface flex items-center gap-2">
                  <Camera className="w-4 h-4 text-primary" />
                  <span>Profile Picture</span>
                </h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Upload any image and drag or zoom to fit it cleanly inside the circle.
                </p>
              </div>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowAvatarModal(false)}
                aria-label="Close profile picture editor"
                className="dpad-focus p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />

            {sourceUrl ? (
              <div className="space-y-4">
                {/* Interactive Circular Crop Viewport */}
                <div className="flex justify-center">
                  <div
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onWheel={(e) => {
                      e.preventDefault();
                      handleZoomChange(zoom + (e.deltaY < 0 ? 0.12 : -0.12));
                    }}
                    className={`relative w-[268px] h-[268px] rounded-2xl overflow-hidden bg-zinc-950 border border-outline-variant select-none touch-none ${
                      isDragging ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                  >
                    <img
                      ref={imgRef}
                      src={sourceUrl}
                      alt="Adjust profile crop"
                      draggable={false}
                      onLoad={(e) => {
                        const el = e.currentTarget;
                        if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                          setImgDims({ w: el.naturalWidth, h: el.naturalHeight });
                        }
                      }}
                      onError={() => {
                        setErrorMsg('Browser could not decode this image file.');
                        setSourceUrl(null);
                      }}
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: `${dispW}px`,
                        height: `${dispH}px`,
                        maxWidth: 'none',
                        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                      }}
                      className="pointer-events-none select-none"
                    />

                    {/* Circular Cutout Overlay */}
                    <div
                      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none border-2 border-primary/85 shadow-[0_0_0_999px_rgba(4,6,11,0.72)]"
                      style={{ width: CROP_DIAMETER, height: CROP_DIAMETER }}
                    >
                      {isDragging && (
                        <div className="absolute inset-0 rounded-full border border-dashed border-white/35" />
                      )}
                    </div>

                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] text-white/80 flex items-center gap-1 pointer-events-none whitespace-nowrap">
                      <Move className="w-3 h-3 text-primary" />
                      <span>Drag to position</span>
                    </div>
                  </div>
                </div>

                {/* Zoom & Reset Controls */}
                <div className="flex items-center gap-3 px-1">
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom - 0.2)}
                    aria-label="Zoom out"
                    className="p-1.5 rounded-lg glass-card text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={3.5}
                    step={0.02}
                    value={zoom}
                    onChange={(e) => handleZoomChange(Number(e.target.value))}
                    aria-label="Zoom image"
                    className="flex-1 accent-primary h-1.5 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom + 0.2)}
                    aria-label="Zoom in"
                    className="p-1.5 rounded-lg glass-card text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono text-primary w-10 text-right tabular-nums">
                    {zoom.toFixed(1)}x
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    title="Reset position"
                    aria-label="Reset position"
                    className="p-1.5 rounded-lg glass-card text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer"
                  >
                    Pick Another Image
                  </button>
                  <button
                    type="button"
                    disabled={saving || !imgDims}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Circle Photo'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) loadFile(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl border-2 border-dashed border-outline-variant hover:border-primary/60 bg-black/25 p-6 flex flex-col items-center justify-center text-center gap-3 cursor-pointer transition-colors"
                >
                  {profileAvatarUrl ? (
                    <img
                      src={profileAvatarUrl}
                      alt="Current profile avatar"
                      className="w-24 h-24 rounded-full object-cover border-2 border-primary/60 shadow-lg"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-white/10 border border-outline-variant flex items-center justify-center text-primary">
                      <ImagePlus className="w-8 h-8" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-on-surface">
                      {profileAvatarUrl ? 'Choose a new image' : 'Select or drop any image'}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Supports JPG, PNG, and WebP. You will adjust the circle crop next.
                    </p>
                  </div>
                </div>

                {profileAvatarUrl && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRemove()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card text-xs font-medium text-rose-400 hover:border-rose-400/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Photo</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
