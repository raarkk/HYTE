import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FolderCog,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LocalFolderTrack } from '../types/music';
import { formatBytes } from '../utils/offlineAudioDb';
import { ArtworkImage } from './ArtworkImage';

interface LocalMusicFolderShelfProps {
  externalQuery?: string;
}

export const LocalMusicFolderShelf: React.FC<LocalMusicFolderShelfProps> = ({
  externalQuery = '',
}) => {
  const {
    localFolderConfig,
    localFolderTracks,
    localFolderSubfolders,
    localFolderPlaylistTags,
    localFolderScanning,
    localFolderError,
    createOrPickLocalMusicFolder,
    enableFallbackLocalMusicFolder,
    reconnectLocalMusicFolder,
    rescanLocalMusicFolder,
    disconnectLocalMusicFolder,
    setLocalFolderIncludeJson,
    createLocalMusicSubfolder,
    updateLocalMusicTrackOrg,
    upgradeLocalMusicTrackAudio,
    deleteLocalMusicTrack,
    importFilesToLocalMusicFolder,
    playLocalFolderQueue,
    playTrack,
    currentTrack,
    isPlaying,
  } = useApp();

  const [folderNameInput, setFolderNameInput] = useState(
    localFolderConfig.folderName || 'Raarkk Music'
  );
  const [newSubfolderName, setNewSubfolderName] = useState('');
  const [selectedSubfolder, setSelectedSubfolder] = useState<string>('__all__');
  const [selectedTag, setSelectedTag] = useState<string>('__all__');
  const [localSearch, setLocalSearch] = useState('');
  const [previewsOnly, setPreviewsOnly] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);

  // Organize Track Modal State
  const [editingItem, setEditingItem] = useState<LocalFolderTrack | null>(null);
  const [editSubfolder, setEditSubfolder] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [editStem, setEditStem] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);

  // Delete Confirmation Modal State
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<LocalFolderTrack | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const previewCount = useMemo(
    () => localFolderTracks.filter((item) => item.audioKind === 'preview_30s').length,
    [localFolderTracks]
  );

  const totalSizeBytes = useMemo(
    () => localFolderTracks.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [localFolderTracks]
  );

  const filteredTracks = useMemo(() => {
    const q = (localSearch || externalQuery).trim().toLowerCase();
    return localFolderTracks.filter((item) => {
      if (selectedSubfolder === '__root__' && item.subfolder !== '') return false;
      if (
        selectedSubfolder !== '__all__' &&
        selectedSubfolder !== '__root__' &&
        item.subfolder !== selectedSubfolder
      ) {
        return false;
      }
      if (selectedTag !== '__all__' && !item.playlistTags.includes(selectedTag)) {
        return false;
      }
      if (previewsOnly && item.audioKind !== 'preview_30s') {
        return false;
      }
      if (q) {
        const hay = [
          item.track.title,
          item.track.artist,
          item.subfolder,
          item.stem,
          ...item.playlistTags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    localFolderTracks,
    selectedSubfolder,
    selectedTag,
    previewsOnly,
    localSearch,
    externalQuery,
  ]);

  const handleCreateOrPickFolder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPickingFolder(true);
    try {
      await createOrPickLocalMusicFolder(folderNameInput);
    } finally {
      setPickingFolder(false);
    }
  };

  const handleAddSubfolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubfolderName.trim()) return;
    const res = await createLocalMusicSubfolder(newSubfolderName.trim());
    if (res.ok && res.subfolder) {
      setNewSubfolderName('');
      setSelectedSubfolder(res.subfolder);
    }
  };

  const openOrganizeModal = (item: LocalFolderTrack) => {
    setEditingItem(item);
    setEditSubfolder(item.subfolder);
    setEditTags([...item.playlistTags]);
    setNewTagInput('');
    setEditStem(item.stem);
  };

  const handleSaveOrganize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingOrg(true);
    try {
      const pendingTag = newTagInput.trim();
      const mergedTags = pendingTag
        ? Array.from(new Set([...editTags, pendingTag]))
        : editTags;
      const res = await updateLocalMusicTrackOrg(editingItem.id, {
        newSubfolder: editSubfolder.trim(),
        newPlaylistTags: mergedTags,
        newStem: editStem.trim() || editingItem.stem,
      });
      if (res.ok) {
        setEditingItem(null);
      }
    } finally {
      setSavingOrg(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteItem) return;
    setDeletingItem(true);
    try {
      await deleteLocalMusicTrack(confirmDeleteItem.id);
      setConfirmDeleteItem(null);
    } finally {
      setDeletingItem(false);
    }
  };

  // State 1: Needs Re-Permission for Remembered Folder
  if (localFolderConfig.permissionState === 'needs_permission') {
    return (
      <div className="rounded-xl border border-outline-variant bg-surface-low/60 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/35 flex items-center justify-center text-primary shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-on-surface">
                Reconnect "{localFolderConfig.folderName}"
              </h3>
              <p className="text-xs text-on-surface-variant max-w-xl leading-relaxed">
                Your browser remembers your local music folder, but requires a quick tap to restore
                read &amp; write permission for this session.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => void reconnectLocalMusicFolder()}
            className="dpad-focus min-h-[44px] px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Grant Folder Access</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => void handleCreateOrPickFolder()}
            disabled={pickingFolder}
            className="dpad-focus min-h-[44px] px-4 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer whitespace-nowrap"
          >
            Choose Different Folder
          </button>

          <button
            type="button"
            onClick={() => void enableFallbackLocalMusicFolder(localFolderConfig.folderName)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer whitespace-nowrap"
          >
            Use Mobile Vault Mode
          </button>
        </div>

        {localFolderError && (
          <p className="text-xs text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{localFolderError}</span>
          </p>
        )}
      </div>
    );
  }

  // State 2: First-Time Folder Setup
  if (localFolderConfig.permissionState === 'unconfigured') {
    return (
      <div className="rounded-xl border border-outline-variant bg-surface-low/50 p-5 space-y-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/10 border border-outline-variant flex items-center justify-center text-primary shrink-0">
            <FolderPlus className="w-5 h-5" />
          </div>
          <div className="space-y-1 flex-1 min-w-[220px]">
            <h3 className="font-display text-base font-bold text-on-surface">
              Create or Select Your Device Music Folder
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Pick a location on your phone or PC and name your folder anything you want. Audio,
              matching <span className="font-mono text-on-surface">.lrc</span> lyrics, and optional{' '}
              <span className="font-mono text-on-surface">.json</span> metadata are saved strictly
              on your device — never uploaded to a server.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateOrPickFolder} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              placeholder="Name your folder (e.g. My Offline Music)"
              aria-label="Music folder name"
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            {localFolderConfig.fsSupported ? (
              <button
                type="submit"
                disabled={pickingFolder}
                data-tv-focusable="true"
                className="dpad-focus min-h-[44px] px-5 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {pickingFolder ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderOpen className="w-4 h-4" />
                )}
                <span>Pick Parent &amp; Create Folder</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void enableFallbackLocalMusicFolder(folderNameInput)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <HardDrive className="w-4 h-4" />
                <span>Create Device Music Vault</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={localFolderConfig.includeMetadataJson}
                onChange={(e) => void setLocalFolderIncludeJson(e.target.checked)}
                className="accent-primary w-4 h-4"
              />
              <span>Also save companion .json metadata &amp; playlist tags</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {localFolderConfig.fsSupported && (
                <button
                  type="button"
                  onClick={() => void enableFallbackLocalMusicFolder(folderNameInput)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer whitespace-nowrap"
                >
                  Use Browser Download + Vault Fallback
                </button>
              )}

              <label className="min-h-[40px] px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-on-surface hover:border-outline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5 text-primary" />
                <span>Import Audio / .LRC Files</span>
                <input
                  type="file"
                  multiple
                  accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac,.lrc,.txt,.json"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void importFilesToLocalMusicFolder(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </form>

        {!localFolderConfig.fsSupported && (
          <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              Your mobile or browser environment restricts direct directory handles (common on iOS
              Safari &amp; Firefox). Raarkk automatically uses paired file downloads + local device
              vault storage so offline playback and synced .LRC lyrics still work seamlessly.
            </span>
          </div>
        )}
      </div>
    );
  }

  // State 3: Ready Workspace (Direct File System Access OR Mobile Fallback Vault)
  return (
    <div className="space-y-4">
      {/* Folder Summary & Toolbar */}
      <div className="rounded-xl border border-outline-variant bg-surface-low/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FolderOpen className="w-4 h-4 text-primary shrink-0" />
              <span className="font-display text-sm font-bold text-on-surface truncate">
                {localFolderConfig.folderName}
              </span>
              <span className="text-[11px] font-mono text-on-surface-variant">
                {localFolderConfig.mode === 'fs_access'
                  ? '· Device Folder Access'
                  : '· Mobile Vault + Paired Downloads'}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant tabular-nums mt-0.5">
              {localFolderTracks.length} track{localFolderTracks.length === 1 ? '' : 's'} ·{' '}
              {formatBytes(totalSizeBytes)} · {localFolderSubfolders.length} subfolder
              {localFolderSubfolders.length === 1 ? '' : 's'}
              {previewCount > 0 ? ` · ${previewCount} 30s preview${previewCount === 1 ? '' : 's'}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filteredTracks.length > 0 && (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => playLocalFolderQueue(filteredTracks)}
                className="dpad-focus min-h-[44px] px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play {selectedSubfolder !== '__all__' || selectedTag !== '__all__' ? 'Filtered' : 'All'}</span>
              </button>
            )}

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => void rescanLocalMusicFolder()}
              disabled={localFolderScanning}
              className="dpad-focus min-h-[44px] px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${localFolderScanning ? 'animate-spin' : ''}`} />
              <span>Rescan</span>
            </button>

            <label className="min-h-[44px] px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5 text-primary" />
              <span>Import Files</span>
              <input
                type="file"
                multiple
                accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac,.lrc,.txt,.json"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    const targetSub =
                      selectedSubfolder !== '__all__' && selectedSubfolder !== '__root__'
                        ? selectedSubfolder
                        : '';
                    void importFilesToLocalMusicFolder(e.target.files, targetSub);
                    e.target.value = '';
                  }
                }}
              />
            </label>

            {localFolderConfig.fsSupported && (
              <button
                type="button"
                onClick={() => void handleCreateOrPickFolder()}
                disabled={pickingFolder}
                className="min-h-[44px] px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer whitespace-nowrap"
              >
                Change Folder
              </button>
            )}

            <button
              type="button"
              onClick={() => void disconnectLocalMusicFolder()}
              className="min-h-[44px] px-3 py-2 rounded-xl glass-card text-xs font-medium text-on-surface-variant hover:text-rose-300 cursor-pointer whitespace-nowrap"
            >
              Disconnect
            </button>
          </div>
        </div>

        {/* Subfolder creator + JSON companion toggle + local search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-outline-variant/60">
          <form onSubmit={handleAddSubfolder} className="flex items-center gap-2">
            <input
              type="text"
              value={newSubfolderName}
              onChange={(e) => setNewSubfolderName(e.target.value)}
              placeholder="New subfolder (e.g. Workout)"
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary w-48"
            />
            <button
              type="submit"
              disabled={!newSubfolderName.trim()}
              className="min-h-[40px] px-3 py-1.5 rounded-lg glass-card text-xs font-semibold text-on-surface hover:border-primary/50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Subfolder</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={localFolderConfig.includeMetadataJson}
                onChange={(e) => void setLocalFolderIncludeJson(e.target.checked)}
                className="accent-primary w-4 h-4"
              />
              <span>Save .json metadata</span>
            </label>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Filter local tracks..."
                className="min-h-[40px] pl-8 pr-7 py-1 rounded-lg bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary w-44"
              />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {localFolderError && (
          <p className="text-xs text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{localFolderError}</span>
          </p>
        )}
      </div>

      {/* Subfolder Filter Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mr-1">
          Folders:
        </span>
        {(
          [
            ['__all__', 'All'],
            ['__root__', 'Root'],
            ...localFolderSubfolders.map((sf) => [sf, sf] as [string, string]),
          ] as Array<[string, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedSubfolder(key)}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              selectedSubfolder === key
                ? 'bg-on-surface text-background'
                : 'glass-card text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {label}
          </button>
        ))}

        {previewCount > 0 && (
          <button
            type="button"
            onClick={() => setPreviewsOnly((v) => !v)}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ml-auto ${
              previewsOnly
                ? 'bg-amber-400/20 border border-amber-400/50 text-amber-200'
                : 'glass-card text-amber-300/90 hover:border-amber-400/40'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>30s Previews ({previewCount})</span>
          </button>
        )}
      </div>

      {/* Custom Playlist Tags Filter Strip */}
      {localFolderPlaylistTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mr-1 inline-flex items-center gap-1">
            <Tag className="w-3 h-3" />
            <span>Tags:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedTag('__all__')}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              selectedTag === '__all__'
                ? 'bg-primary text-zinc-950'
                : 'glass-card text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Tags
          </button>
          {localFolderPlaylistTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(selectedTag === tag ? '__all__' : tag)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                selectedTag === tag
                  ? 'bg-primary text-zinc-950'
                  : 'glass-card text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Scanned Local Tracks List */}
      {localFolderScanning ? (
        <div className="py-10 flex items-center justify-center gap-2.5 text-xs text-on-surface-variant">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Scanning "{localFolderConfig.folderName}" for audio &amp; .lrc files...</span>
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="rounded-xl border border-outline-variant/70 p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-on-surface">
            {localFolderTracks.length === 0
              ? `No music files in "${localFolderConfig.folderName}" yet`
              : 'No local songs match your current folder or tag filter'}
          </p>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            Download any song with &ldquo;Save to Folder&rdquo;, or tap &ldquo;Import Files&rdquo;
            to load MP3, M4A, FLAC, WAV, and matching .LRC files from your device.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-outline-variant">
          {filteredTracks.map((item) => {
            const isActiveTrack = currentTrack?.id === item.id;
            const metaSegments = [
              item.track.artist,
              item.subfolder ? item.subfolder : 'Root',
              formatBytes(item.sizeBytes),
              item.hasLrcFile ? `${item.lyrics.length} .LRC lines` : 'No .LRC',
              item.hasJsonFile ? '.JSON' : '',
              ...item.playlistTags,
            ].filter(Boolean);

            return (
              <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => playLocalFolderQueue(filteredTracks, item.id)}
                  className="dpad-focus min-h-[44px] flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded-lg"
                >
                  <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant relative">
                    <ArtworkImage
                      src={item.track.artworkUrl}
                      alt={item.track.artworkAlt}
                      className="w-full h-full object-cover"
                    />
                    {isActiveTrack && isPlaying && (
                      <span className="absolute inset-0 bg-black/55 flex items-center justify-center text-[10px] font-mono font-bold text-primary">
                        PLAY
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-on-surface truncate">
                        {item.track.title}
                      </p>
                      {item.audioKind === 'preview_30s' && (
                        <span
                          title="This song was saved as a 30-second catalog preview because full-length audio wasn't available. Tap Upgrade Audio to attach a full file."
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/45 text-[11px] font-semibold text-amber-300 shrink-0"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>30s Preview</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-on-surface-variant truncate">
                      {metaSegments.join(' · ')}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => playTrack(item.track, 0)}
                    aria-label={`Play ${item.track.title}`}
                    className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg glass-card text-xs font-semibold text-on-surface hover:border-primary/50 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>

                  {item.audioKind === 'preview_30s' && (
                    <label
                      title="Replace 30s preview with a full-length audio file while keeping .LRC lyrics"
                      className="min-h-[40px] px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upgrade Audio</span>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void upgradeLocalMusicTrackAudio(item.id, file);
                        }}
                      />
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={() => openOrganizeModal(item)}
                    title="Move subfolder, edit playlist tags, or rename paired files"
                    className="min-h-[40px] px-2.5 rounded-lg glass-card text-xs font-medium text-on-surface-variant hover:text-on-surface inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FolderCog className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Organize</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteItem(item)}
                    aria-label={`Delete ${item.track.title}`}
                    className="min-h-[40px] min-w-[40px] px-2 rounded-lg glass-card text-on-surface-variant hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Organize Song Modal (Subfolder + Playlist Tags + Paired Rename) */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingItem(null)}
        >
          <form
            onSubmit={handleSaveOrganize}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl glass-panel p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-on-surface truncate">
                  Organize Local Song
                </h3>
                <p className="text-xs text-on-surface-variant truncate">{editingItem.track.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close"
                className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Subfolder inside {localFolderConfig.folderName}
              </label>
              <input
                type="text"
                value={editSubfolder}
                onChange={(e) => setEditSubfolder(e.target.value)}
                placeholder="Leave empty for Root, or enter folder name (e.g. Workout)"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary"
              />
              {localFolderSubfolders.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditSubfolder('')}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                      editSubfolder === ''
                        ? 'bg-on-surface text-background font-semibold'
                        : 'glass-card text-on-surface-variant'
                    }`}
                  >
                    Root
                  </button>
                  {localFolderSubfolders.map((sf) => (
                    <button
                      key={sf}
                      type="button"
                      onClick={() => setEditSubfolder(sf)}
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                        editSubfolder === sf
                          ? 'bg-on-surface text-background font-semibold'
                          : 'glass-card text-on-surface-variant'
                      }`}
                    >
                      {sf}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Paired Base Filename (keeps audio, .lrc &amp; .json matched)
              </label>
              <input
                type="text"
                value={editStem}
                onChange={(e) => setEditStem(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-surface-low border border-outline-variant text-xs font-mono text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-on-surface">Custom Playlist Tags</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newTagInput.trim()) {
                      e.preventDefault();
                      const t = newTagInput.trim();
                      setEditTags((prev) => Array.from(new Set([...prev, t])));
                      setNewTagInput('');
                    }
                  }}
                  placeholder="Add tag (e.g. Roadtrip, Late Night)"
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    const t = newTagInput.trim();
                    if (!t) return;
                    setEditTags((prev) => Array.from(new Set([...prev, t])));
                    setNewTagInput('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl glass-card text-xs font-semibold text-on-surface cursor-pointer"
                >
                  Add
                </button>
              </div>

              {editTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {editTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setEditTags((prev) => prev.filter((x) => x !== tag))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/20 border border-primary/45 text-xs text-primary cursor-pointer"
                    >
                      <span>{tag}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOrg}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingOrg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Organization</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl glass-panel p-5 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-on-surface">
                Delete Local Song Files?
              </h3>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                This will remove <strong className="text-on-surface">{confirmDeleteItem.audioFileName}</strong>
                {confirmDeleteItem.lrcFileName ? `, ${confirmDeleteItem.lrcFileName}` : ''}
                {confirmDeleteItem.jsonFileName ? `, and ${confirmDeleteItem.jsonFileName}` : ''} from
                your device storage.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Keep Files
              </button>
              <button
                type="button"
                disabled={deletingItem}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingItem && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Files</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
