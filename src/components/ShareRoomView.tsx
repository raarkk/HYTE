import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowBigUp,
  Flame,
  Headphones,
  Heart,
  Lock,
  Pause,
  Play,
  Plus,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';

export const ShareRoomView: React.FC = () => {
  const {
    isGuest,
    authUser,
    profileAvatarUrl,
    setActiveView,
    tracks,
    currentTrack,
    isPlaying,
    workerTime,
    activeRoom,
    availableRooms,
    roomMessages,
    createShareRoom,
    joinShareRoom,
    leaveShareRoom,
    toggleRoomPlayPause,
    roomSelectTrack,
    upvoteRoomQueueItem,
    addSongToRoomQueue,
    triggerRoomReaction,
    sendRoomMessage,
  } = useApp();

  const [newRoomName, setNewRoomName] = useState('Late Night Silver');
  const [queueQuery, setQueueQuery] = useState('');
  const [chatText, setChatText] = useState('');

  const isHost = Boolean(
    activeRoom && authUser && activeRoom.hostId === authUser.uid
  );
  const displayTrack =
    tracks.find((t) => t.id === activeRoom?.currentTrackId) || currentTrack || null;

  if (isGuest || !authUser) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-4xl mx-auto space-y-6">
        <div className="rounded-2xl glass-panel p-7 sm:p-9 space-y-5 shadow-xl">
          <div className="inline-flex items-center gap-2 text-amber-300 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            <span>Signed-In Account Required</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface">
            Raarkk Share — Listen Together in Real Time
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Guest accounts can preview local playback and lyrics, while hosting or joining live
            real-time Share Rooms requires signing in with a Username or Passkey account.
          </p>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('onboarding')}
            className="dpad-focus inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-on-surface text-background text-sm font-semibold shadow-lg hover:opacity-90 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Sign In with Username or Passkey</span>
          </motion.button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1360px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl glass-panel p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
            {profileAvatarUrl ? (
              <img
                src={profileAvatarUrl}
                alt={authUser.displayName}
                className="w-5 h-5 rounded-full object-cover border border-primary/40"
              />
            ) : (
              <Radio className="w-4 h-4" />
            )}
            <span>Raarkk Share · Real-Time Sync</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            {activeRoom ? activeRoom.roomName : 'Host or Join a Listening Room'}
          </h1>
          <p className="text-xs text-on-surface-variant">
            {activeRoom
              ? `Hosted by ${activeRoom.hostName} · Room ID: ${activeRoom.id}`
              : 'Synchronize playback clock, collaborative queue, and reactions with friends.'}
          </p>
        </div>

        {activeRoom ? (
          <button
            type="button"
            onClick={leaveShareRoom}
            className="px-4 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-rose-400/50 cursor-pointer self-start lg:self-auto"
          >
            Leave Room
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void createShareRoom(newRoomName);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Room name..."
              className="px-3.5 py-2 rounded-xl glass-card text-xs text-on-surface focus:outline-none focus:border-primary/50 w-56"
            />
            <motion.button
              whileTap={{ scale: 0.95 }}
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold shadow cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Host New Room</span>
            </motion.button>
          </form>
        )}
      </div>

      {/* Lobby if no active room */}
      {!activeRoom ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {availableRooms.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 rounded-2xl glass-panel p-8 text-center space-y-2">
              <Users className="w-8 h-8 text-primary mx-auto opacity-80" />
              <p className="text-sm font-semibold text-on-surface">No active rooms right now</p>
              <p className="text-xs text-on-surface-variant">
                Click &ldquo;Host New Room&rdquo; above to start a real-time collaborative session.
              </p>
            </div>
          ) : (
            availableRooms.map((room) => {
              const roomTrack = tracks.find((t) => t.id === room.currentTrackId);
              return (
                <motion.div
                  key={room.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl glass-card p-4 space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                      <ArtworkImage
                        src={roomTrack?.artworkUrl || ''}
                        alt={roomTrack?.title || room.roomName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-on-surface truncate">
                        {room.roomName}
                      </p>
                      <p className="text-xs text-on-surface-variant truncate">
                        Host: {room.hostName}
                        {roomTrack ? ` · ${roomTrack.title}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => joinShareRoom(room.id)}
                    className="w-full py-2 rounded-xl bg-white/10 border border-outline-variant text-primary text-xs font-semibold hover:bg-white/15 cursor-pointer"
                  >
                    Join Listening Room
                  </button>
                </motion.div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl glass-panel p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="w-28 h-28 rounded-xl overflow-hidden border border-outline-variant shrink-0">
                <ArtworkImage
                  src={displayTrack?.artworkUrl || ''}
                  alt={displayTrack?.artworkAlt || activeRoom.roomName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-primary tabular-nums">
                  {isHost ? 'HOST CONTROL ACTIVE' : 'SYNCED TO HOST CLOCK'} ·{' '}
                  {formatTime(workerTime)}
                </span>
                <h2 className="font-display text-xl font-bold text-on-surface truncate">
                  {displayTrack?.title || 'Queue a live track to begin'}
                </h2>
                <p className="text-xs text-on-surface-variant truncate">
                  {displayTrack
                    ? `${displayTrack.artist}${displayTrack.bpm ? ` · ${displayTrack.bpm} BPM` : ''}`
                    : 'No track selected yet'}
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  {isHost && displayTrack && (
                    <button
                      type="button"
                      onClick={() => void toggleRoomPlayPause()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause Room' : 'Play Room'}</span>
                    </button>
                  )}

                  {(
                    [
                      ['fire', Flame],
                      ['heart', Heart],
                      ['headphones', Headphones],
                      ['sparkles', Sparkles],
                    ] as const
                  ).map(([key, Icon]) => (
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      key={key}
                      type="button"
                      onClick={() => void triggerRoomReaction(key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg glass-card text-xs text-on-surface hover:border-outline cursor-pointer"
                    >
                      <Icon className="w-3.5 h-3.5 text-primary" />
                      <span className="font-mono tabular-nums">{activeRoom.reactions?.[key] || 0}</span>
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base text-on-surface">
                  Collaborative Upvote Queue
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addSongToRoomQueue(queueQuery);
                    setQueueQuery('');
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={queueQuery}
                    onChange={(e) => setQueueQuery(e.target.value)}
                    placeholder="Search any song to queue..."
                    className="px-3 py-1.5 rounded-lg glass-card text-xs text-on-surface focus:outline-none w-44 sm:w-52"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-white/15 border border-outline text-primary text-xs font-semibold cursor-pointer"
                  >
                    + Queue
                  </button>
                </form>
              </div>

              {activeRoom.queue.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-6">
                  Room queue is empty. Search and add any live song above so listeners can vote.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {activeRoom.queue.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                          <ArtworkImage
                            src={item.artworkUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-on-surface truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-on-surface-variant truncate">
                            {item.artist} · Requested by {item.requestedBy}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isHost && (
                          <button
                            type="button"
                            onClick={() => void roomSelectTrack(item.trackId)}
                            className="px-2.5 py-1 rounded-lg glass-card text-xs text-on-surface hover:text-primary cursor-pointer"
                          >
                            Play Now
                          </button>
                        )}
                        <motion.button
                          whileTap={{ scale: 0.9 }}
                          type="button"
                          onClick={() => void upvoteRoomQueueItem(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-card text-primary text-xs font-mono font-semibold cursor-pointer"
                        >
                          <ArrowBigUp className="w-4 h-4" />
                          <span>{item.votes}</span>
                        </motion.button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl glass-panel flex flex-col h-[460px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between">
              <span className="font-display font-semibold text-sm text-on-surface">
                Live Room Chat
              </span>
              <span className="text-[11px] font-mono text-primary">Raarkk Live</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {roomMessages.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-8">
                  Say hello to everyone listening in {activeRoom.roomName}.
                </p>
              ) : (
                roomMessages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl glass-card px-3.5 py-2.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-primary">{msg.senderName}</span>
                      <span className="text-on-surface-variant font-mono">
                        {msg.createdAtLabel}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface">{msg.text}</p>
                  </motion.div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                void sendRoomMessage(chatText);
                setChatText('');
              }}
              className="p-3 border-t border-outline-variant flex items-center gap-2 bg-black/20"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Send message to room..."
                className="flex-1 px-3.5 py-2 rounded-xl glass-card text-xs text-on-surface focus:outline-none focus:border-primary/50"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-on-surface text-background cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
