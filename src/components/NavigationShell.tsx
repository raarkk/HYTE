import React from 'react';
import { motion } from 'motion/react';
import { Bookmark, Cast, Home, Radio, Search, Settings, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RaarkkLogo } from './HyteLogo';
import { corruptCrazinessText, pickNoEscapeStaticPhrase } from '../utils/noEscapeGlitch';

export const NavigationShell: React.FC = () => {
  const {
    hasCompletedSetup,
    activeView,
    setActiveView,
    showSearchModal,
    setShowSearchModal,
    setShowFullscreenPlayer,
    authUser,
    hoProfile,
    userDisplayName,
    profileAvatarUrl,
    isGuest,
    isOffline,
    connectedNearbyDevice,
    setShowNearbyModal,
    noEscapeActive,
    noEscapeGlitchTick,
  } = useApp();

  if (!hasCompletedSetup || activeView === 'onboarding') {
    return null;
  }

  const navClick = (view: 'home' | 'library' | 'settings' | 'account') => {
    setShowSearchModal(false);
    setShowFullscreenPlayer(false);
    setActiveView(view);
  };

  const settingsHighlighted =
    (activeView === 'settings' ||
      activeView === 'privacy' ||
      activeView === 'terms' ||
      activeView === 'changelogs' ||
      activeView === 'usageofweb') &&
    !showSearchModal;

  const isSignedIn = Boolean((authUser && !isGuest) || hoProfile);
  const accountBadge = authUser && !isGuest ? 'Synced' : hoProfile ? 'HO Sync' : 'Guest';

  return (
    <>
      {/* Desktop / TV Left Icon Rail — Black & Silver Glassmorphism + 4-Way D-Pad Focus */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className="hidden md:flex fixed left-0 top-0 bottom-0 w-[72px] z-40 flex-col items-center justify-between py-4 glass-panel border-y-0 border-l-0"
      >
        <div className="flex flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-1">
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              data-tv-focusable="true"
              onClick={() => navClick('account')}
              title={`${userDisplayName} · Account (/account)`}
              aria-label={`Open Account (${userDisplayName})`}
              className={`dpad-focus relative w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer border overflow-visible ${
                activeView === 'account' && !showSearchModal
                  ? 'border-primary ring-2 ring-primary/50 bg-surface-container-highest shadow-lg'
                  : 'border-outline-variant bg-white/10 hover:border-primary/60'
              }`}
            >
              {profileAvatarUrl ? (
                <img
                  src={profileAvatarUrl}
                  alt={userDisplayName}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <span className="font-display font-bold text-sm text-primary">
                  {(userDisplayName[0] || 'R').toUpperCase()}
                </span>
              )}
              {isSignedIn && (
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-zinc-950" />
              )}
            </motion.button>
            <span className="font-mono text-[9px] font-medium text-primary/75 tracking-tight leading-none select-none">
              {noEscapeActive ? 'HELL' : '{Alpha}'}
            </span>
          </div>

          <nav className="flex flex-col items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              data-tv-focusable="true"
              onClick={() => navClick('home')}
              title={isOffline ? 'Home (Unavailable Offline)' : 'Home'}
              aria-label="Home"
              className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer relative ${
                isOffline
                  ? 'opacity-35 text-on-surface-variant'
                  : (activeView === 'home' || activeView === 'music') && !showSearchModal
                  ? 'bg-surface-container-highest text-primary border border-outline'
                  : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
              }`}
            >
              <Home className="w-5 h-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                if (isOffline) {
                  navClick('library');
                  return;
                }
                setShowSearchModal(!showSearchModal);
              }}
              title={
                isOffline
                  ? 'Search (Unavailable Offline)'
                  : 'Search Songs, Lyrics, Artists, Albums & Playlists'
              }
              aria-label="Search"
              className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isOffline
                  ? 'opacity-35 text-on-surface-variant'
                  : showSearchModal || activeView === 'search'
                  ? 'bg-surface-container-highest text-primary border border-outline'
                  : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
              }`}
            >
              <Search className="w-5 h-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              data-tv-focusable="true"
              onClick={() => navClick('library')}
              title="Library & Downloaded Offline Songs"
              aria-label="Library"
              className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                (activeView === 'library' ||
                  activeView === 'artist' ||
                  activeView === 'album' ||
                  activeView === 'playlist') &&
                !showSearchModal
                  ? 'bg-surface-container-highest text-primary border border-outline'
                  : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
              }`}
            >
              <Bookmark className="w-5 h-5" />
            </motion.button>
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setShowSearchModal(false);
              setShowFullscreenPlayer(false);
              setActiveView('studio');
            }}
            title={isOffline ? 'Lyrics Sync Studio (Unavailable Offline)' : 'Lyrics Sync Studio'}
            aria-label="Lyrics Sync Studio"
            className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isOffline
                ? 'opacity-35 text-on-surface-variant'
                : activeView === 'studio'
                ? 'bg-surface-container-highest text-primary border border-outline'
                : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setShowSearchModal(false);
              setShowFullscreenPlayer(false);
              setActiveView('share');
            }}
            title={isOffline ? 'Raarkk Share (Unavailable Offline)' : 'Raarkk Share'}
            aria-label="Raarkk Share"
            className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              isOffline
                ? 'opacity-35 text-on-surface-variant'
                : activeView === 'share'
                ? 'bg-surface-container-highest text-primary border border-outline'
                : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
            }`}
          >
            <Radio className="w-5 h-5" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => navClick('settings')}
            title="Settings"
            aria-label="Settings"
            className={`dpad-focus w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              settingsHighlighted
                ? 'bg-surface-container-highest text-primary border border-outline'
                : 'text-primary/70 hover:text-primary hover:bg-surface-container-high/70'
            }`}
          >
            <Settings className="w-5 h-5" />
          </motion.button>
        </div>
      </aside>

      {/* Mobile Top Bar (flows with scroll to keep sticky bottom chrome under 15% height) */}
      <header className="md:hidden h-12 px-4 flex items-center justify-between glass-panel border-x-0 border-t-0 relative z-30">
        <button
          type="button"
          onClick={() => navClick(isOffline ? 'library' : 'home')}
          className="flex items-center gap-1.5 min-h-[44px] text-on-surface cursor-pointer whitespace-nowrap shrink-0"
        >
          <RaarkkLogo className="w-5 h-5 text-primary" />
          <span className="font-display font-bold text-base tracking-tight">
            {noEscapeActive
              ? corruptCrazinessText('Raarkk', 'nav-brand', noEscapeGlitchTick, 'medium')
              : 'Raarkk'}
          </span>
          <span className="font-mono text-[10px] font-medium text-primary/80 tracking-wide">
            {noEscapeActive ? pickNoEscapeStaticPhrase(noEscapeGlitchTick) : '{Alpha}'}
          </span>
        </button>

        <div className="flex items-center gap-1">
          {!isOffline && (
            <button
              type="button"
              onClick={() => setShowNearbyModal(true)}
              aria-label="Mirror or Play on Nearby Device"
              title="Mirror / Play on Nearby TV or PC"
              className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                connectedNearbyDevice
                  ? 'bg-primary/20 text-primary'
                  : 'text-primary/80 hover:text-primary'
              }`}
            >
              <Cast className="w-4 h-4" />
              {connectedNearbyDevice && (
                <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearchModal(false);
              setActiveView('studio');
            }}
            aria-label="Sync Studio"
            className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isOffline
                ? 'opacity-35 text-on-surface-variant'
                : activeView === 'studio'
                ? 'bg-primary/15 text-primary'
                : 'text-primary/80 hover:text-primary'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearchModal(false);
              setActiveView('share');
            }}
            aria-label="Raarkk Share"
            className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isOffline
                ? 'opacity-35 text-on-surface-variant'
                : activeView === 'share'
                ? 'bg-primary/15 text-primary'
                : 'text-primary/80 hover:text-primary'
            }`}
          >
            <Radio className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navClick('account')}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[11px] font-medium border border-outline-variant bg-surface-container-high text-on-surface-variant whitespace-nowrap shrink-0 cursor-pointer"
          >
            {profileAvatarUrl && (
              <img
                src={profileAvatarUrl}
                alt="Account avatar"
                className="w-4 h-4 rounded-full object-cover border border-white/20 shrink-0"
              />
            )}
            <span>{isOffline ? 'Offline' : accountBadge}</span>
          </button>
        </div>
      </header>

      {/* Mobile Bottom Horizontal Navigation — Home, Search, Library, Settings */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-[50px] z-50 glass-panel border-x-0 border-b-0 grid grid-cols-4 items-center px-2"
      >
        <button
          type="button"
          onClick={() => navClick('home')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            isOffline
              ? 'opacity-35 text-on-surface-variant'
              : (activeView === 'home' || activeView === 'music') && !showSearchModal
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Home className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isOffline) {
              navClick('library');
              return;
            }
            setShowSearchModal(!showSearchModal);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            isOffline
              ? 'opacity-35 text-on-surface-variant'
              : showSearchModal || activeView === 'search'
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Search className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Search</span>
        </button>

        <button
          type="button"
          onClick={() => navClick('library')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            (activeView === 'library' ||
              activeView === 'artist' ||
              activeView === 'album' ||
              activeView === 'playlist') &&
            !showSearchModal
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Bookmark className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Library</span>
        </button>

        <button
          type="button"
          onClick={() => navClick('settings')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
            settingsHighlighted ? 'text-primary' : 'text-on-surface-variant'
          }`}
        >
          <Settings className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none">Settings</span>
        </button>
      </nav>
    </>
  );
};
