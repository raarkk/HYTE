/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NavigationShell } from './components/NavigationShell';
import { PersistentPlayerBar } from './components/PersistentPlayerBar';
import { FullscreenPlayerModal } from './components/FullscreenPlayerModal';
import { SearchModal } from './components/SearchModal';
import { QueueDrawerModal } from './components/QueueDrawerModal';
import { OnboardingView } from './components/OnboardingView';
import { HomeView } from './components/HomeView';
import { LibraryAndArtistView } from './components/LibraryAndArtistView';
import { LyricsSyncStudioView } from './components/LyricsSyncStudioView';
import { ShareRoomView } from './components/ShareRoomView';
import { SettingsThemesView } from './components/SettingsThemesView';

const AppShell: React.FC = () => {
  const { activeView, toastMessage, batterySaverActive } = useApp();

  const isOnboarding = activeView === 'onboarding';

  return (
    <MotionConfig reducedMotion={batterySaverActive ? 'always' : 'user'}>
      <div className="min-h-screen bg-background text-on-surface font-body relative selection:bg-primary/20 selection:text-primary transition-colors duration-500">
        {/* Dynamic Album-Cover & Blue-Silver Ambient Backdrop */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
          <div
            className="ambient-orb absolute -top-[18%] left-[12%] w-[680px] h-[680px] rounded-full blur-[140px] opacity-80 transition-colors duration-700"
            style={{ backgroundColor: 'var(--adaptive-glow-1)' }}
          />
          <div
            className="ambient-orb absolute top-[35%] -right-[10%] w-[560px] h-[560px] rounded-full blur-[150px] opacity-70 transition-colors duration-700"
            style={{ backgroundColor: 'var(--adaptive-glow-2)', animationDelay: '-6s' }}
          />
        </div>

        <NavigationShell />

        <main
          className={
            isOnboarding
              ? 'w-full min-h-screen'
              : 'w-full min-h-screen pt-14 md:pt-2 pb-36 md:pb-24 md:pl-[72px]'
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeView === 'onboarding' && <OnboardingView />}
              {activeView === 'home' && <HomeView />}
              {(activeView === 'library' || activeView === 'artist') && <LibraryAndArtistView />}
              {activeView === 'studio' && <LyricsSyncStudioView />}
              {activeView === 'share' && <ShareRoomView />}
              {activeView === 'settings' && <SettingsThemesView />}
            </motion.div>
          </AnimatePresence>
        </main>

        <PersistentPlayerBar />
        <FullscreenPlayerModal />
        <SearchModal />
        <QueueDrawerModal />

        {/* Animated Feedback Toast */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              key={toastMessage}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="fixed bottom-36 md:bottom-24 right-4 sm:right-8 z-[75] flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface-container-highest/95 backdrop-blur-xl border border-primary/35 text-xs font-medium text-on-surface shadow-2xl"
            >
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
