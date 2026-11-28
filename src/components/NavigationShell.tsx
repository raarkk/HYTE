import React from 'react';
import { motion } from 'motion/react';
import { Bookmark, Home, Radio, Search, Settings, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HyteLogo } from './HyteLogo';

export const NavigationShell: React.FC = () => {
  const {
    activeView,
    setActiveView,
    showSearchModal,
    setShowSearchModal,
    setShowFullscreenPlayer,
    firebaseUser,
    isGuest,
  } = useApp();

  if (activeView === 'onboarding') {
    return null;
  }

  const navClick = (view: 'home' | 'library' | 'settings') => {
    setShowSearchModal(false);
    setShowFullscreenPlayer(false);
    setActiveView(view);
  };

  return (
    <>
      {/* Desktop Left Icon Rail — matches reference screenshots */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className="hidden md:flex fixed left-0 top-0 bottom-0 w-[72px] z-40 flex-col items-center justify-between py-4 bg-surface-low/95 backdrop-blur-xl border-r border-outline-variant"
      >
        <div className="flex flex-col items-center gap-6">
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => navClick('home')}
            title="Hyte Music Home"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-on-surface hover:text-primary transition-colors cursor-pointer"
          >
            <HyteLogo className="w-7 h-7" />
          </motion.button>

          <nav className="flex flex-col items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => navClick('home')}
              title="Home"
              aria-label="Home"
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer relative ${
                activeView === 'home' && !showSearchModal
                  ? 'bg-surface-container-highest text-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
              }`}
            >
              <Home className="w-5 h-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => setShowSearchModal(!showSearchModal)}
              title="Search (YouTube Music & Live Catalog)"
              aria-label="Search"
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                showSearchModal
                  ? 'bg-surface-container-highest text-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
              }`}
            >
              <Search className="w-5 h-5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => navClick('library')}
              title="Library & Artist Profiles"
              aria-label="Library"
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                (activeView === 'library' || activeView === 'artist') && !showSearchModal
                  ? 'bg-surface-container-highest text-primary'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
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
            onClick={() => {
              setShowSearchModal(false);
              setShowFullscreenPlayer(false);
              setActiveView('studio');
            }}
            title="Lyrics Sync Studio"
            aria-label="Lyrics Sync Studio"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              activeView === 'studio'
                ? 'bg-surface-container-highest text-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => {
              setShowSearchModal(false);
              setShowFullscreenPlayer(false);
              setActiveView('share');
            }}
            title="Hyte Music Share"
            aria-label="Hyte Music Share"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              activeView === 'share'
                ? 'bg-surface-container-highest text-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
            }`}
          >
            <Radio className="w-5 h-5" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => navClick('settings')}
            title="Settings & Themes"
            aria-label="Settings"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              activeView === 'settings' && !showSearchModal
                ? 'bg-surface-container-highest text-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70'
            }`}
          >
            <Settings className="w-5 h-5" />
          </motion.button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 z-40 px-4 flex items-center justify-between bg-surface-low/95 backdrop-blur-xl border-b border-outline-variant">
        <button
          type="button"
          onClick={() => navClick('home')}
          className="flex items-center gap-2.5 text-on-surface cursor-pointer"
        >
          <HyteLogo className="w-6 h-6 text-primary" />
          <span className="font-display font-bold text-base tracking-tight">Hyte Music</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowSearchModal(false);
              setActiveView('studio');
            }}
            aria-label="Sync Studio"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'studio'
                ? 'bg-primary/15 text-primary'
                : 'text-on-surface-variant hover:text-on-surface'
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
            aria-label="Hyte Share"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'share'
                ? 'bg-primary/15 text-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Radio className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveView('onboarding')}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-outline-variant bg-surface-container-high text-on-surface-variant"
          >
            {firebaseUser && !isGuest ? 'Google' : 'Guest'}
          </button>
        </div>
      </header>

      {/* Mobile Bottom Horizontal Navigation — Home, Search, Library, Settings */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-16 z-50 bg-surface-low/95 backdrop-blur-xl border-t border-outline-variant grid grid-cols-4 items-center px-2"
      >
        <button
          type="button"
          onClick={() => navClick('home')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'home' && !showSearchModal
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Home</span>
        </button>

        <button
          type="button"
          onClick={() => setShowSearchModal(!showSearchModal)}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors cursor-pointer ${
            showSearchModal ? 'text-primary' : 'text-on-surface-variant'
          }`}
        >
          <Search className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Search</span>
        </button>

        <button
          type="button"
          onClick={() => navClick('library')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors cursor-pointer ${
            (activeView === 'library' || activeView === 'artist') && !showSearchModal
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Bookmark className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Library</span>
        </button>

        <button
          type="button"
          onClick={() => navClick('settings')}
          className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'settings' && !showSearchModal
              ? 'text-primary'
              : 'text-on-surface-variant'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[11px] font-medium leading-none">Settings</span>
        </button>
      </nav>
    </>
  );
};
