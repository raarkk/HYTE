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
import { NearbyMirrorModal } from './components/NearbyMirrorModal';
import { NearbyRemoteHudModal } from './components/NearbyRemoteHudModal';
import { NearbyReceiverNotice } from './components/NearbyReceiverNotice';
import { OnboardingView } from './components/OnboardingView';
import { HomeView } from './components/HomeView';
import { LibraryAndArtistView } from './components/LibraryAndArtistView';
import { DynamicMusicPagesView } from './components/DynamicMusicPagesView';
import { LyricsSyncStudioView } from './components/LyricsSyncStudioView';
import { ShareRoomView } from './components/ShareRoomView';
import { SettingsThemesView } from './components/SettingsThemesView';
import { AccountView } from './components/AccountView';
import { LegalPagesView } from './components/LegalPagesView';
import { ChangelogsView } from './components/ChangelogsView';
import { UsageOfWebView } from './components/UsageOfWebView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { DownloadProgressTray } from './components/DownloadProgressTray';
import { ProfileAvatarCropperModal } from './components/ProfileAvatarCropperModal';
import { NoEscapeOverlay } from './components/NoEscapeOverlay';
import { NoEscapeIntroInterstitial } from './components/NoEscapeIntroInterstitial';
import { NoEscapeExitInterstitial } from './components/NoEscapeExitInterstitial';
import { SecretHorrorViews } from './components/SecretHorrorViews';

const AppShell: React.FC = () => {
  const {
    hasCompletedSetup,
    activeView,
    setActiveView,
    setLibraryShelf,
    isOffline,
    toastMessage,
    batterySaverActive,
    performanceMode,
    albumVignette,
    noEscapeActive,
    noEscapeIntroPending,
    setNoEscapeIntroPending,
    noEscapeExitPending,
    finishNoEscapeExit,
    userDisplayName,
  } = useApp();

  const hideShellChrome = !hasCompletedSetup || activeView === 'onboarding' || activeView === 'notfound';
  const reduceMotion = batterySaverActive || performanceMode;

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div className="min-h-screen bg-background text-on-surface font-body relative isolate selection:bg-primary/20 selection:text-primary transition-colors duration-500">
        {/* Album-Reactive Ambient Wash & Glowing Orbs */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div
            className="absolute inset-0 transition-all duration-700"
            style={{
              background:
                'radial-gradient(ellipse 75% 55% at 18% 8%, var(--adaptive-glow-1) 0%, transparent 65%), radial-gradient(ellipse 65% 55% at 88% 85%, var(--adaptive-glow-2) 0%, transparent 65%)',
            }}
          />
          {!performanceMode && !batterySaverActive && !noEscapeActive && (
            <>
              <div
                className="ambient-orb absolute -top-[18%] left-[12%] w-[680px] h-[680px] rounded-full blur-[145px] opacity-85 transition-colors duration-700"
                style={{ backgroundColor: 'var(--adaptive-glow-1)' }}
              />
              <div
                className="ambient-orb absolute top-[35%] -right-[10%] w-[560px] h-[560px] rounded-full blur-[155px] opacity-75 transition-colors duration-700"
                style={{ backgroundColor: 'var(--adaptive-glow-2)', animationDelay: '-6s' }}
              />
            </>
          )}
        </div>

        {/* Dynamic Side Vignette for Any Hovered/Viewed Album Cover (Not Current Song) */}
        <div
          aria-hidden="true"
          className={`fixed inset-y-0 left-0 w-36 sm:w-56 pointer-events-none z-[5] transition-opacity duration-300 ${
            albumVignette && !noEscapeActive ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background: albumVignette
              ? `linear-gradient(90deg, ${albumVignette.primary}55 0%, ${albumVignette.secondary}26 42%, transparent 100%)`
              : undefined,
          }}
        />
        <div
          aria-hidden="true"
          className={`fixed inset-y-0 right-0 w-36 sm:w-56 pointer-events-none z-[5] transition-opacity duration-300 ${
            albumVignette && !noEscapeActive ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background: albumVignette
              ? `linear-gradient(270deg, ${albumVignette.primary}55 0%, ${albumVignette.secondary}26 42%, transparent 100%)`
              : undefined,
          }}
        />

        <NavigationShell />

        <OfflineIndicator
          isOffline={isOffline}
          onOpenLibrary={() => {
            setLibraryShelf('cached');
            setActiveView('library');
          }}
        />

        <main
          className={
            hideShellChrome
              ? 'relative z-10 w-full min-h-screen'
              : 'relative z-10 w-full min-h-screen pt-0 md:pt-2 pb-28 md:pb-24 md:pl-[72px]'
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
              transition={{ duration: reduceMotion ? 0.08 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeView === 'onboarding' && <OnboardingView />}
              {activeView === 'home' && <HomeView />}
              {(activeView === 'library' || activeView === 'artist') && <LibraryAndArtistView />}
              {(activeView === 'music' ||
                activeView === 'album' ||
                activeView === 'playlist' ||
                activeView === 'search') && <DynamicMusicPagesView />}
              {activeView === 'studio' && <LyricsSyncStudioView />}
              {activeView === 'share' && <ShareRoomView />}
              {activeView === 'account' && <AccountView />}
              {activeView === 'settings' && <SettingsThemesView />}
              {activeView === 'changelogs' && <ChangelogsView />}
              {activeView === 'usageofweb' && <UsageOfWebView />}
              {activeView === 'privacy' && <LegalPagesView page="privacy" />}
              {activeView === 'terms' && <LegalPagesView page="terms" />}
              {(activeView === 'void' ||
                activeView === 'echo' ||
                activeView === 'confession' ||
                activeView === 'notfound') && <SecretHorrorViews mode={activeView} />}
            </motion.div>
          </AnimatePresence>
        </main>

        <PersistentPlayerBar />
        <FullscreenPlayerModal />
        <SearchModal />
        <QueueDrawerModal />
        <NearbyMirrorModal />
        <NearbyRemoteHudModal />
        <NearbyReceiverNotice />
        <DownloadProgressTray />
        <ProfileAvatarCropperModal />
        <NoEscapeOverlay />
        {noEscapeIntroPending && !noEscapeExitPending && (
          <NoEscapeIntroInterstitial onComplete={() => setNoEscapeIntroPending(false)} />
        )}
        {noEscapeExitPending && (
          <NoEscapeExitInterstitial
            username={userDisplayName}
            onComplete={finishNoEscapeExit}
          />
        )}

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
              transition={{ duration: 0.18 }}
              className="fixed bottom-32 md:bottom-24 right-4 sm:right-8 z-[75] flex items-center gap-2 px-4 py-2.5 rounded-full glass-panel border border-primary/35 text-xs font-medium text-on-surface shadow-2xl"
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
