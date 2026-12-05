import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Cast, CheckCircle2, Loader2, Monitor, RefreshCw, Sliders, Tv, Unplug, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const NearbyMirrorModal: React.FC = () => {
  const {
    showNearbyModal,
    setShowNearbyModal,
    setShowRemoteHud,
    nearbyDevices,
    connectedNearbyDevice,
    nearbyScanning,
    refreshNearbyDevices,
    requestNearbyConnect,
    pairNearbyDevice,
    disconnectNearbyDevice,
    currentTrack,
    activateNoEscape,
  } = useApp();

  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [pinCode, setPinCode] = useState('');
  const [directPin, setDirectPin] = useState('');
  const [pairError, setPairError] = useState<string | null>(null);
  const [pairing, setPairing] = useState(false);

  useEffect(() => {
    if (!showNearbyModal) return;
    void refreshNearbyDevices();
    setPairError(null);
    const intervalId = window.setInterval(() => {
      void refreshNearbyDevices();
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, [showNearbyModal, refreshNearbyDevices]);

  const selectedDevice = nearbyDevices.find((d) => d.deviceId === selectedDeviceId) || null;

  const handleVerifyAndPair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeviceId || pinCode.trim().length < 4) return;
    setPairing(true);
    setPairError(null);
    const result = await pairNearbyDevice(selectedDeviceId, pinCode.trim());
    setPairing(false);
    if (result.ok) {
      setSelectedDeviceId(null);
      setPinCode('');
      setShowNearbyModal(false);
    } else {
      setPairError(result.error || 'Verification code did not match.');
    }
  };

  const handleDirectCodePair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (directPin.trim().length < 4) return;
    setPairing(true);
    setPairError(null);
    const result = await pairNearbyDevice('', directPin.trim());
    setPairing(false);
    if (result.ok) {
      setDirectPin('');
      setSelectedDeviceId(null);
      setShowNearbyModal(false);
    } else {
      setPairError(result.error || 'No open receiver matched that 4-digit code.');
    }
  };

  return (
    <AnimatePresence>
      {showNearbyModal && (
        <motion.div
          key="nearby-mirror-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowNearbyModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            role="dialog"
            aria-modal="true"
            aria-label="Play on Nearby TV or PC"
            className="w-full max-w-md rounded-2xl glass-panel p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Cast className="w-5 h-5 text-primary" />
                <div>
                  <h2 className="font-display font-bold text-base text-on-surface">
                    Play on Nearby Device
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">
                    Remote Mirror · Full audio on TV or PC
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowNearbyModal(false)}
                aria-label="Close"
                className="dpad-focus p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {connectedNearbyDevice && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      Connected to {connectedNearbyDevice.name}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {currentTrack
                        ? `Playing "${currentTrack.title}" remotely`
                        : 'Select any song to play on this device'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      setShowNearbyModal(false);
                      setShowRemoteHud(true);
                    }}
                    className="dpad-focus inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/20 border border-primary/40 text-xs font-semibold text-primary hover:bg-primary/30 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Remote</span>
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={disconnectNearbyDevice}
                    className="dpad-focus inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-xs text-rose-300 hover:bg-white/15 cursor-pointer shrink-0"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">
                Available TVs &amp; Computers
              </span>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => void refreshNearbyDevices()}
                className="dpad-focus inline-flex items-center gap-1.5 text-xs text-primary hover:underline cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${nearbyScanning ? 'animate-spin' : ''}`} />
                <span>Scan Nearby</span>
              </button>
            </div>

            {nearbyScanning && nearbyDevices.length === 0 ? (
              <div className="py-8 flex flex-col items-center gap-2 text-xs text-on-surface-variant">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span>Looking for Raarkk on nearby TVs and PCs...</span>
              </div>
            ) : nearbyDevices.length === 0 ? (
              <div className="rounded-xl glass-card p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-on-surface">No nearby TV or PC found yet</p>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  Keep Raarkk open on your TV or Computer on the same Wi-Fi, or enter its 4-digit
                  receiver code directly below.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {nearbyDevices.map((dev) => {
                  const isSelected = selectedDeviceId === dev.deviceId;
                  const isActive = connectedNearbyDevice?.deviceId === dev.deviceId;
                  const cleanName = (dev.name || '').trim().toLowerCase();
                  const isUnnamed =
                    !cleanName || cleanName === 'unknown' || cleanName === 'unnamed device';
                  return (
                    <button
                      key={dev.deviceId}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => {
                        if (isUnnamed) {
                          setShowNearbyModal(false);
                          activateNoEscape();
                          return;
                        }
                        setSelectedDeviceId(dev.deviceId);
                        setPinCode('');
                        setPairError(null);
                        void requestNearbyConnect(dev.deviceId);
                      }}
                      className={`dpad-focus w-full flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors text-left cursor-pointer ${
                        isUnnamed
                          ? 'bg-black/80 border-red-900/60 hover:border-red-500/80'
                          : isSelected || isActive
                          ? 'bg-white/10 border-primary/50'
                          : 'glass-card hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isUnnamed
                              ? 'bg-red-950/60 text-red-400 border border-red-800/50'
                              : 'bg-white/10 text-primary'
                          }`}
                        >
                          {dev.deviceType === 'tv' ? (
                            <Tv className="w-4 h-4" />
                          ) : (
                            <Monitor className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p
                              className={`text-xs font-semibold truncate ${
                                isUnnamed ? 'font-mono text-zinc-400 tracking-widest' : 'text-on-surface'
                              }`}
                            >
                              {isUnnamed ? '──────────' : dev.name}
                            </p>
                            {dev.sameWifi && !isUnnamed && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-medium text-emerald-300 shrink-0">
                                Same Wi-Fi
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-on-surface-variant uppercase">
                            {isUnnamed
                              ? `${dev.deviceType} · [No Name]`
                              : `${dev.deviceType} Receiver`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          isUnnamed ? 'text-red-400 font-mono' : 'text-primary'
                        }`}
                      >
                        {isActive ? 'Connected' : isUnnamed ? 'Connect →' : 'Verify Code →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedDevice ? (
              <form
                onSubmit={handleVerifyAndPair}
                className="rounded-xl bg-black/35 border border-outline-variant p-3.5 space-y-3"
              >
                <p className="text-xs text-on-surface">
                  Enter the 4-digit verification code displayed on{' '}
                  <span className="font-semibold text-primary">{selectedDevice.name}</span>:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="4829"
                    className="flex-1 px-3 py-2 rounded-lg bg-surface-low border border-outline-variant text-center font-mono text-sm font-bold tracking-[0.25em] text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={pairing || pinCode.length < 4}
                    className="px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {pairing ? 'Verifying...' : 'Pair & Play'}
                  </button>
                </div>
                {pairError && <p className="text-[11px] text-rose-400">{pairError}</p>}
              </form>
            ) : (
              <form
                onSubmit={handleDirectCodePair}
                className="rounded-xl bg-black/25 border border-outline-variant p-3.5 space-y-2.5"
              >
                <p className="text-[11px] text-on-surface-variant">
                  Receiver Code: tap a device above or generate a 4-digit Cast code in Account on
                  your TV/PC to pair
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={directPin}
                    onChange={(e) => {
                      setDirectPin(e.target.value.replace(/[^0-9]/g, ''));
                      setPairError(null);
                    }}
                    placeholder="4-digit code"
                    aria-label="4-digit receiver code"
                    className="flex-1 px-3 py-2 rounded-lg bg-surface-low border border-outline-variant text-center font-mono text-sm font-bold tracking-[0.25em] text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={pairing || directPin.length < 4}
                    className="px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {pairing ? 'Pairing...' : 'Pair'}
                  </button>
                </div>
                {pairError && <p className="text-[11px] text-rose-400">{pairError}</p>}
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
