// Real Dual Audio Engine: YouTube IFrame Player API + HTML5 <audio> + Offline IndexedDB Blob
import { AudioProfileId, Track } from '../types/music';
import { getOfflineAudioBlob } from './offlineAudioDb';

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface AudioCallbacks {
  onTimeUpdate: (currentTime: number, duration: number, isPlaying: boolean) => void;
  onStateChange: (isPlaying: boolean) => void;
  onEnded: () => void;
  onError: (message: string) => void;
  onFallbackNeeded?: (track: Track, failedVideoId?: string) => Promise<boolean> | boolean;
}

class LiveAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytLoadingPromise: Promise<void> | null = null;
  private ytPollTimer: ReturnType<typeof setInterval> | null = null;
  private ytWatchdogTimer: ReturnType<typeof setTimeout> | null = null;

  private mode: 'none' | 'html5' | 'youtube' = 'none';
  private callbacks: AudioCallbacks | null = null;
  private volume = 0.75;
  private muted = false;
  private playbackRate = 1.0;
  private pendingSeek: number | null = null;
  private currentStreamFallbackUrl: string | null = null;
  private currentStreamFallbackTrackId: string | null = null;
  private activeObjectUrl: string | null = null;
  private activeTrackRef: Track | null = null;
  private activeHtml5TrackId: string | null = null;
  private activeHtml5Seq = 0;
  private playSeq = 0;
  private localBlobResolver: ((trackId: string) => Promise<Blob | null>) | null = null;

  public setLocalBlobResolver(resolver: ((trackId: string) => Promise<Blob | null>) | null) {
    this.localBlobResolver = resolver;
  }

  public setCallbacks(cb: AudioCallbacks) {
    this.callbacks = cb;
  }

  public warmup(): void {
    if (typeof window === 'undefined') return;
    this.ensureHtmlAudio();
    void this.loadYouTubeIframeApi();
  }

  private isHtml5EventCurrent(): boolean {
    return (
      this.mode === 'html5' &&
      this.activeHtml5Seq === this.playSeq &&
      Boolean(this.activeTrackRef?.id) &&
      this.activeHtml5TrackId === this.activeTrackRef?.id
    );
  }

  private ensureHtmlAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (this.audioEl) return this.audioEl;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';

    audio.addEventListener('timeupdate', () => {
      if (!this.isHtml5EventCurrent()) return;
      const fullFallback = this.activeTrackRef?.duration || 210;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fullFallback;
      this.callbacks?.onTimeUpdate(audio.currentTime, dur, !audio.paused);
    });

    audio.addEventListener('loadedmetadata', () => {
      if (!this.isHtml5EventCurrent()) return;
      const fullFallback = this.activeTrackRef?.duration || 210;
      if (this.pendingSeek !== null) {
        audio.currentTime = Math.min(this.pendingSeek, audio.duration || fullFallback);
        this.pendingSeek = null;
      }
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fullFallback;
      this.callbacks?.onTimeUpdate(audio.currentTime, dur, !audio.paused);
    });

    audio.addEventListener('play', () => {
      if (this.isHtml5EventCurrent()) this.callbacks?.onStateChange(true);
    });

    audio.addEventListener('pause', () => {
      if (this.isHtml5EventCurrent() && !audio.ended) this.callbacks?.onStateChange(false);
    });

    audio.addEventListener('ended', () => {
      if (this.isHtml5EventCurrent()) this.callbacks?.onEnded();
    });

    audio.addEventListener('error', () => {
      if (!this.isHtml5EventCurrent() || !audio.getAttribute('src')) return;
      const currentId = this.activeTrackRef?.id || null;
      if (
        this.currentStreamFallbackUrl &&
        this.currentStreamFallbackTrackId === currentId &&
        audio.src !== this.currentStreamFallbackUrl
      ) {
        const directUrl = this.currentStreamFallbackUrl;
        this.currentStreamFallbackUrl = null;
        this.currentStreamFallbackTrackId = null;
        audio.removeAttribute('crossorigin');
        audio.src = directUrl;
        audio.play().catch(() => {
          if (this.isHtml5EventCurrent()) {
            this.callbacks?.onStateChange(false);
            this.callbacks?.onError('Audio stream unavailable for this track');
          }
        });
        return;
      }
      this.callbacks?.onStateChange(false);
      this.callbacks?.onError('Unable to load live audio stream');
    });

    this.audioEl = audio;
    this.ensureWebAudioGraph(audio);
    return audio;
  }

  private loadYouTubeIframeApi(): Promise<void> {
    if (typeof window === 'undefined') return Promise.resolve();
    if (this.ytReady && this.ytPlayer) return Promise.resolve();
    if (this.ytLoadingPromise) return this.ytLoadingPromise;

    this.ytLoadingPromise = new Promise<void>((resolve) => {
      const mountPlayer = () => {
        // Keep inside viewport bounds so Chromium/PC browsers do not suspend occluded offscreen media
        let div = document.getElementById('raarkk-yt-player');
        if (!div) {
          div = document.createElement('div');
          div.id = 'raarkk-yt-player';
          div.style.position = 'fixed';
          div.style.width = '2px';
          div.style.height = '2px';
          div.style.right = '0px';
          div.style.bottom = '0px';
          div.style.opacity = '0.01';
          div.style.pointerEvents = 'none';
          div.style.zIndex = '0';
          document.body.appendChild(div);
        }
        if (!window.YT?.Player) {
          resolve();
          return;
        }
        if (this.ytPlayer) {
          resolve();
          return;
        }
        this.ytPlayer = new window.YT.Player('raarkk-yt-player', {
          height: 2,
          width: 2,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              this.ytReady = true;
              e.target.setVolume(Math.round(this.volume * 100));
              try {
                e.target.setPlaybackRate?.(this.playbackRate);
              } catch {
                // ignore unsupported YT playback rate
              }
              if (this.muted) e.target.mute();
              else e.target.unMute();
              resolve();
            },
            onStateChange: (e) => {
              if (this.mode !== 'youtube') return;
              const PS = window.YT?.PlayerState;
              if (!PS) return;
              if (e.data === PS.PLAYING) {
                this.clearYtWatchdog();
                this.callbacks?.onStateChange(true);
                try {
                  const cur = this.ytPlayer?.getCurrentTime() || 0;
                  const dur = this.ytPlayer?.getDuration() || 0;
                  if (dur > 0) this.callbacks?.onTimeUpdate(cur, dur, true);
                } catch {
                  // ignore
                }
                this.startYtPoller();
              } else if (e.data === PS.BUFFERING) {
                this.clearYtWatchdog();
              } else if (e.data === PS.PAUSED) {
                this.callbacks?.onStateChange(false);
                this.stopYtPoller();
                try {
                  const cur = this.ytPlayer?.getCurrentTime() || 0;
                  const dur = this.ytPlayer?.getDuration() || 0;
                  if (dur > 0) this.callbacks?.onTimeUpdate(cur, dur, false);
                } catch {
                  // ignore
                }
              } else if (e.data === PS.ENDED) {
                this.clearYtWatchdog();
                this.stopYtPoller();
                this.callbacks?.onEnded();
              }
            },
            onError: () => {
              if (this.mode !== 'youtube') return;
              this.clearYtWatchdog();
              this.stopYtPoller();
              void this.handleYoutubeFailure(this.playSeq);
            },
          },
        });
      };

      if (window.YT?.Player) {
        mountPlayer();
        return;
      }

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevReady) prevReady();
        mountPlayer();
      };

      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }

      // Safety fallback if YT iframe script is blocked by network/adblocker
      setTimeout(() => {
        if (!this.ytReady) {
          this.ytLoadingPromise = null;
          resolve();
        }
      }, 6500);
    });

    return this.ytLoadingPromise;
  }

  private async handleYoutubeFailure(seq: number): Promise<void> {
    if (seq !== this.playSeq) return;
    const track = this.activeTrackRef;
    if (!track) return;
    const failedVid = track.youtubeVideoId;
    if (await this.tryPlayOfflineBlob(track, 0, true, seq)) {
      return;
    }
    if (seq !== this.playSeq) return;
    if (this.callbacks?.onFallbackNeeded) {
      const recovered = await this.callbacks.onFallbackNeeded(track, failedVid);
      if (recovered || seq !== this.playSeq) return;
    }
    const fallbackStream = track.streamUrl;
    if (fallbackStream) {
      await this.startHtml5Stream(fallbackStream, 0, true, seq, track.id);
      return;
    }
    this.callbacks?.onStateChange(false);
    this.callbacks?.onError('YouTube audio unavailable for this upload; try another match');
  }

  private startYtWatchdog(seq: number, trackId: string) {
    this.clearYtWatchdog();
    this.ytWatchdogTimer = setTimeout(() => {
      if (seq !== this.playSeq || this.mode !== 'youtube' || !this.ytPlayer) return;
      if (this.activeTrackRef?.id !== trackId) return;
      try {
        const ps = this.ytPlayer.getPlayerState();
        if (ps === 1 || ps === 3) return; // PLAYING or BUFFERING
        // Kick playback once in case initial loadVideoById cued instead of playing
        this.ytPlayer.unMute();
        this.ytPlayer.setVolume(Math.round(this.volume * 100));
        this.ytPlayer.playVideo();
      } catch {
        // ignore
      }
      this.ytWatchdogTimer = setTimeout(() => {
        if (seq !== this.playSeq || this.mode !== 'youtube' || !this.ytPlayer) return;
        if (this.activeTrackRef?.id !== trackId) return;
        try {
          const ps = this.ytPlayer.getPlayerState();
          if (ps === 1 || ps === 3) return;
        } catch {
          // treat as failed
        }
        void this.handleYoutubeFailure(seq);
      }, 2400);
    }, 2400);
  }

  private clearYtWatchdog() {
    if (this.ytWatchdogTimer) {
      clearTimeout(this.ytWatchdogTimer);
      this.ytWatchdogTimer = null;
    }
  }

  private startYtPoller() {
    this.stopYtPoller();
    this.ytPollTimer = setInterval(() => {
      if (this.mode !== 'youtube' || !this.ytPlayer) return;
      try {
        const cur = this.ytPlayer.getCurrentTime() || 0;
        const dur = this.ytPlayer.getDuration() || 0;
        const ps = this.ytPlayer.getPlayerState();
        const isPlaying = ps === (window.YT?.PlayerState?.PLAYING ?? 1);
        if (dur > 0) {
          this.callbacks?.onTimeUpdate(cur, dur, isPlaying);
        }
      } catch {
        // ignore transient player read
      }
    }, 150);
  }

  private stopYtPoller() {
    if (this.ytPollTimer) {
      clearInterval(this.ytPollTimer);
      this.ytPollTimer = null;
    }
  }

  private revokeActiveObjectUrl() {
    if (this.activeObjectUrl) {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch {
        // ignore revoke errors
      }
      this.activeObjectUrl = null;
    }
  }

  private async tryPlayOfflineBlob(
    track: Track,
    startTime: number,
    autoplay: boolean,
    seq: number
  ): Promise<boolean> {
    let blob: Blob | null = null;
    if (this.localBlobResolver) {
      try {
        blob = await this.localBlobResolver(track.id);
      } catch {
        blob = null;
      }
    }
    if (!blob || blob.size < 1024) {
      blob = await getOfflineAudioBlob(track.id, {
        id: track.id,
        streamUrl: track.streamUrl,
        youtubeVideoId: track.youtubeVideoId,
        title: track.title,
      });
    }
    if (seq !== this.playSeq || this.activeTrackRef?.id !== track.id) return false;
    if (!blob || blob.size < 1024) return false;

    const blobUrl = URL.createObjectURL(blob);
    if (seq !== this.playSeq || this.activeTrackRef?.id !== track.id) {
      URL.revokeObjectURL(blobUrl);
      return false;
    }
    this.revokeActiveObjectUrl();
    this.activeObjectUrl = blobUrl;
    await this.startHtml5Blob(blobUrl, startTime, autoplay, seq, track.id);
    return true;
  }

  public cueTrack(track: Track, startTime = 0): void {
    this.playSeq += 1;
    this.stopCurrent();
    this.activeTrackRef = track;
    this.pendingSeek = Math.max(0, startTime);
    this.mode = 'none';
  }

  public async playTrack(track: Track, startTime = 0, autoplay = true): Promise<void> {
    const seq = ++this.playSeq;
    this.stopCurrent();
    this.activeTrackRef = track;
    this.pendingSeek = startTime > 0 ? startTime : null;

    if (!autoplay) {
      const cuedOffline = await this.tryPlayOfflineBlob(track, startTime, false, seq);
      if (seq !== this.playSeq) return;
      if (!cuedOffline) {
        this.mode = 'none';
        this.pendingSeek = Math.max(0, startTime);
      }
      return;
    }

    // Always prefer verified track-bound offline audio first when present (online or offline)
    const playedOffline = await this.tryPlayOfflineBlob(track, startTime, autoplay, seq);
    if (seq !== this.playSeq) return;
    if (playedOffline) return;

    const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOfflineNow) {
      this.mode = 'none';
      this.callbacks?.onStateChange(false);
      this.callbacks?.onError(
        `"${track.title}" does not have verified downloaded audio saved yet. Download it while online.`
      );
      return;
    }

    if (track.youtubeVideoId) {
      this.mode = 'youtube';
      await this.loadYouTubeIframeApi();
      if (seq !== this.playSeq) return;

      if (this.mode !== 'youtube' || !this.ytPlayer || !this.ytReady) {
        if (track.streamUrl) {
          await this.startHtml5Stream(track.streamUrl, startTime, autoplay, seq, track.id);
        } else {
          await this.handleYoutubeFailure(seq);
        }
        return;
      }

      this.ytPlayer.setVolume(Math.round(this.volume * 100));
      try {
        this.ytPlayer.setPlaybackRate?.(this.playbackRate);
      } catch {
        // ignore unsupported rate
      }
      if (this.muted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();

      this.ytPlayer.loadVideoById(track.youtubeVideoId, startTime);
      if (autoplay) {
        this.ytPlayer.playVideo();
        this.startYtWatchdog(seq, track.id);
      } else {
        setTimeout(() => this.ytPlayer?.pauseVideo(), 150);
      }
      return;
    }

    if (track.streamUrl) {
      await this.startHtml5Stream(track.streamUrl, startTime, autoplay, seq, track.id);
      return;
    }

    this.mode = 'none';
    this.callbacks?.onStateChange(false);
    this.callbacks?.onError(`No live audio stream available for "${track.title}"`);
  }

  private async startHtml5Blob(
    blobUrl: string,
    startTime: number,
    autoplay: boolean,
    seq: number,
    trackId: string
  ) {
    if (seq !== this.playSeq || this.activeTrackRef?.id !== trackId) return;
    const audio = this.ensureHtmlAudio();
    if (!audio) return;

    this.mode = 'html5';
    this.activeHtml5Seq = seq;
    this.activeHtml5TrackId = trackId;
    this.currentStreamFallbackUrl = null;
    this.currentStreamFallbackTrackId = null;
    audio.removeAttribute('crossorigin');
    audio.volume = this.muted ? 0 : this.volume;
    audio.muted = this.muted;
    this.applyHtml5Rate(audio);
    this.pendingSeek = startTime > 0 ? startTime : null;
    audio.src = blobUrl;

    if (autoplay) {
      try {
        await audio.play();
      } catch {
        if (this.isHtml5EventCurrent()) {
          this.callbacks?.onStateChange(false);
        }
      }
    }
  }

  private async startHtml5Stream(
    streamUrl: string,
    startTime: number,
    autoplay: boolean,
    seq: number,
    trackId: string
  ) {
    if (seq !== this.playSeq || this.activeTrackRef?.id !== trackId) return;
    const audio = this.ensureHtmlAudio();
    if (!audio) return;

    this.mode = 'html5';
    this.activeHtml5Seq = seq;
    this.activeHtml5TrackId = trackId;
    const proxyParams = new URLSearchParams({
      url: streamUrl,
      trackId,
    });
    const proxied = `/api/audio-proxy?${proxyParams.toString()}`;
    this.currentStreamFallbackUrl = streamUrl;
    this.currentStreamFallbackTrackId = trackId;
    audio.crossOrigin = 'anonymous';
    audio.volume = this.muted ? 0 : this.volume;
    audio.muted = this.muted;
    this.applyHtml5Rate(audio);
    this.pendingSeek = startTime > 0 ? startTime : null;
    audio.src = proxied;

    if (autoplay) {
      try {
        await audio.play();
      } catch {
        if (this.isHtml5EventCurrent()) {
          this.callbacks?.onStateChange(false);
        }
      }
    }
  }

  private stopCurrent() {
    this.mode = 'none';
    this.activeHtml5TrackId = null;
    this.currentStreamFallbackUrl = null;
    this.currentStreamFallbackTrackId = null;
    this.pendingSeek = null;
    this.clearYtWatchdog();
    this.stopYtPoller();
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // ignore
      }
    }
    this.revokeActiveObjectUrl();
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // ignore
      }
    }
  }

  public async resume(): Promise<void> {
    if (this.mode === 'none' && this.activeTrackRef) {
      await this.playTrack(this.activeTrackRef, this.pendingSeek || 0, true);
      return;
    }
    if (this.mode === 'youtube' && this.ytPlayer) {
      if (!this.muted) this.ytPlayer.unMute();
      this.ytPlayer.playVideo();
      return;
    }
    if (this.mode === 'html5' && this.audioEl) {
      await this.audioEl.play().catch(() => {
        this.callbacks?.onError('Tap play again to resume live audio');
      });
    }
  }

  public pause(): void {
    this.clearYtWatchdog();
    if (this.mode === 'youtube' && this.ytPlayer) {
      this.ytPlayer.pauseVideo();
    } else if (this.mode === 'html5' && this.audioEl) {
      this.audioEl.pause();
    }
  }

  public seekTo(seconds: number): void {
    const safe = Math.max(0, seconds);
    this.pendingSeek = safe;
    if (this.mode === 'none' && this.activeTrackRef) {
      const dur = this.activeTrackRef.duration || safe || 180;
      this.callbacks?.onTimeUpdate(Math.min(dur, safe), dur, false);
      return;
    }
    if (this.mode === 'youtube' && this.ytPlayer) {
      this.ytPlayer.seekTo(safe, true);
      const dur = this.ytPlayer.getDuration() || this.activeTrackRef?.duration || 0;
      const ps = this.ytPlayer.getPlayerState();
      const isPlaying = ps === (window.YT?.PlayerState?.PLAYING ?? 1);
      if (dur > 0) this.callbacks?.onTimeUpdate(safe, dur, isPlaying);
    } else if (this.mode === 'html5' && this.audioEl) {
      const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : safe;
      const clamped = Math.min(dur, safe);
      this.audioEl.currentTime = clamped;
      this.callbacks?.onTimeUpdate(clamped, dur, !this.audioEl.paused);
    }
  }

  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private filterNodes: BiquadFilterNode[] = [];
  private convolverNode: ConvolverNode | null = null;
  private dryGainNode: GainNode | null = null;
  private wetGainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private activeProfileId: AudioProfileId = 'flat';

  private buildConcertHallImpulse(ctx: AudioContext): AudioBuffer {
    const seconds = 2.4;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const decay = Math.pow(1 - i / length, 2.6);
        const earlyReflection = i < rate * 0.08 ? 0.65 : 1.0;
        data[i] = (Math.random() * 2 - 1) * decay * earlyReflection * 0.65;
      }
    }
    return impulse;
  }

  private ensureWebAudioGraph(audio: HTMLAudioElement): void {
    if (typeof window === 'undefined' || this.audioCtx) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      this.sourceNode = ctx.createMediaElementSource(audio);

      // 4-Band EQ: LowShelf (220Hz), Vocal/Mid (1500Hz), Presence (3200Hz), HighShelf (6500Hz)
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 220;

      const midPeak = ctx.createBiquadFilter();
      midPeak.type = 'peaking';
      midPeak.frequency.value = 1500;
      midPeak.Q.value = 1.1;

      const presencePeak = ctx.createBiquadFilter();
      presencePeak.type = 'peaking';
      presencePeak.frequency.value = 3200;
      presencePeak.Q.value = 1.0;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 6500;

      this.filterNodes = [lowShelf, midPeak, presencePeak, highShelf];

      // Stadium Concert Hall Convolver + Dry/Wet Mix + Analyser
      this.convolverNode = ctx.createConvolver();
      this.convolverNode.buffer = this.buildConcertHallImpulse(ctx);

      this.dryGainNode = ctx.createGain();
      this.dryGainNode.gain.value = 1.0;

      this.wetGainNode = ctx.createGain();
      this.wetGainNode.gain.value = 0.0;

      this.analyserNode = ctx.createAnalyser();
      this.analyserNode.fftSize = 64;
      this.analyserNode.smoothingTimeConstant = 0.78;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyserNode.frequencyBinCount));

      // Chain: Source -> EQ filters -> [Dry + Wet(Convolver)] -> Analyser -> Destination
      this.sourceNode.connect(lowShelf);
      lowShelf.connect(midPeak);
      midPeak.connect(presencePeak);
      presencePeak.connect(highShelf);

      highShelf.connect(this.dryGainNode);
      highShelf.connect(this.convolverNode);
      this.convolverNode.connect(this.wetGainNode);

      this.dryGainNode.connect(this.analyserNode);
      this.wetGainNode.connect(this.analyserNode);
      this.analyserNode.connect(ctx.destination);

      this.applyProfileParameters(this.activeProfileId);
    } catch {
      // Fallback safely if media source already bound or restricted
    }
  }

  private applyProfileParameters(profileId: AudioProfileId): void {
    if (this.filterNodes.length < 4) return;
    const [low, mid, presence, high] = this.filterNodes;
    const now = this.audioCtx?.currentTime || 0;

    let lowGain = 0;
    let midGain = 0;
    let presenceGain = 0;
    let highGain = 0;
    let dryLevel = 1.0;
    let wetLevel = 0.0;

    if (profileId === 'speech') {
      lowGain = -6.0;
      midGain = 6.5;
      presenceGain = 4.5;
      highGain = 2.0;
    } else if (profileId === 'instrumental') {
      lowGain = 3.5;
      midGain = -5.5;
      presenceGain = 2.0;
      highGain = 5.0;
      dryLevel = 0.96;
      wetLevel = 0.08;
    } else if (profileId === 'rock') {
      lowGain = 6.0;
      midGain = 1.5;
      presenceGain = 4.0;
      highGain = 5.5;
      dryLevel = 0.94;
      wetLevel = 0.1;
    } else if (profileId === 'stadium') {
      lowGain = 6.5;
      midGain = 2.5;
      presenceGain = 4.5;
      highGain = 5.0;
      dryLevel = 0.78;
      wetLevel = 0.48;
    }

    low.gain.setTargetAtTime(lowGain, now, 0.04);
    mid.gain.setTargetAtTime(midGain, now, 0.04);
    presence.gain.setTargetAtTime(presenceGain, now, 0.04);
    high.gain.setTargetAtTime(highGain, now, 0.04);
    if (this.dryGainNode) this.dryGainNode.gain.setTargetAtTime(dryLevel, now, 0.04);
    if (this.wetGainNode) this.wetGainNode.gain.setTargetAtTime(wetLevel, now, 0.04);
  }

  public getAudioProfile(): AudioProfileId {
    return this.activeProfileId;
  }

  public setAudioProfile(profileId: AudioProfileId): void {
    this.activeProfileId = profileId;
    if (typeof window === 'undefined') return;
    try {
      if (!this.audioCtx && this.audioEl) {
        this.ensureWebAudioGraph(this.audioEl);
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      this.applyProfileParameters(profileId);
    } catch {
      // Non-fatal Web Audio filter fallback
    }
  }

  public getFrequencyBands(count = 16): number[] {
    if (
      this.mode === 'html5' &&
      this.analyserNode &&
      this.analyserData &&
      this.audioEl &&
      !this.audioEl.paused
    ) {
      this.analyserNode.getByteFrequencyData(this.analyserData);
      const binLen = this.analyserData.length;
      const out: number[] = [];
      for (let i = 0; i < count; i += 1) {
        const idx = Math.min(binLen - 1, Math.floor((i / count) * (binLen * 0.75)));
        out.push(Math.max(0.08, Math.min(1, this.analyserData[idx] / 255)));
      }
      return out;
    }
    return Array.from({ length: count }, () => 0.12);
  }

  private applyHtml5Rate(audio: HTMLAudioElement): void {
    try {
      audio.playbackRate = this.playbackRate;
      const pitched = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitched) pitched.preservesPitch = true;
      if ('webkitPreservesPitch' in pitched) pitched.webkitPreservesPitch = true;
    } catch {
      // ignore unsupported rate
    }
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public setPlaybackRate(rate: number): void {
    const safe = Number.isFinite(rate) ? Math.max(0.5, Math.min(2.0, rate)) : 1.0;
    this.playbackRate = safe;
    if (this.audioEl) {
      this.applyHtml5Rate(this.audioEl);
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.setPlaybackRate?.(safe);
      } catch {
        // ignore unsupported YT playback rate
      }
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.audioEl) {
      this.audioEl.volume = this.muted ? 0 : this.volume;
      this.audioEl.muted = this.muted;
    }
    if (this.ytPlayer && this.ytReady) {
      this.ytPlayer.setVolume(Math.round(this.volume * 100));
      if (this.muted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();
    }
  }
}

export const audioEngine = new LiveAudioEngine();

