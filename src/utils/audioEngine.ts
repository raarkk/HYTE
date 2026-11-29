// Real Dual Audio Engine: YouTube IFrame Player API + HTML5 <audio> with Web Audio AnalyserNode FFT
import { Track } from '../types/music';

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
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
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onStateChange: (isPlaying: boolean) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}

class LiveAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private freqBuffer: Uint8Array | null = null;

  private ytPlayer: YTPlayerInstance | null = null;
  private ytReady = false;
  private ytLoadingPromise: Promise<void> | null = null;
  private ytPollTimer: ReturnType<typeof setInterval> | null = null;

  private mode: 'none' | 'html5' | 'youtube' = 'none';
  private callbacks: AudioCallbacks | null = null;
  private volume = 0.75;
  private muted = false;
  private pendingSeek: number | null = null;
  private currentStreamFallbackUrl: string | null = null;
  private activeTrackRef: Track | null = null;

  public setCallbacks(cb: AudioCallbacks) {
    this.callbacks = cb;
  }

  private ensureHtmlAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (this.audioEl) return this.audioEl;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';

    audio.addEventListener('timeupdate', () => {
      if (this.mode !== 'html5') return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      this.callbacks?.onTimeUpdate(audio.currentTime, dur);
    });

    audio.addEventListener('loadedmetadata', () => {
      if (this.mode !== 'html5') return;
      if (this.pendingSeek !== null) {
        audio.currentTime = Math.min(this.pendingSeek, audio.duration || 30);
        this.pendingSeek = null;
      }
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
      this.callbacks?.onTimeUpdate(audio.currentTime, dur);
    });

    audio.addEventListener('play', () => {
      if (this.mode === 'html5') this.callbacks?.onStateChange(true);
    });

    audio.addEventListener('pause', () => {
      if (this.mode === 'html5' && !audio.ended) this.callbacks?.onStateChange(false);
    });

    audio.addEventListener('ended', () => {
      if (this.mode === 'html5') this.callbacks?.onEnded();
    });

    audio.addEventListener('error', () => {
      if (this.mode !== 'html5') return;
      if (this.currentStreamFallbackUrl && audio.src !== this.currentStreamFallbackUrl) {
        const directUrl = this.currentStreamFallbackUrl;
        this.currentStreamFallbackUrl = null;
        audio.removeAttribute('crossorigin');
        audio.src = directUrl;
        audio.play().catch(() => {
          this.callbacks?.onStateChange(false);
          this.callbacks?.onError('Audio stream unavailable for this track');
        });
        return;
      }
      this.callbacks?.onStateChange(false);
      this.callbacks?.onError('Unable to load live audio stream');
    });

    this.audioEl = audio;
    return audio;
  }

  private ensureAnalyser(audio: HTMLAudioElement) {
    if (typeof window === 'undefined' || this.analyser) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
      this.mediaSource = this.audioCtx.createMediaElementSource(audio);
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
    } catch {
      // If browser rejects MediaElementAudioSourceNode, HTML5 playback continues unaffected
    }
  }

  private loadYouTubeIframeApi(): Promise<void> {
    if (typeof window === 'undefined') return Promise.resolve();
    if (this.ytReady && this.ytPlayer) return Promise.resolve();
    if (this.ytLoadingPromise) return this.ytLoadingPromise;

    this.ytLoadingPromise = new Promise<void>((resolve) => {
      const mountPlayer = () => {
        if (!document.getElementById('hyte-yt-player')) {
          const div = document.createElement('div');
          div.id = 'hyte-yt-player';
          div.style.position = 'fixed';
          div.style.width = '1px';
          div.style.height = '1px';
          div.style.left = '-9999px';
          div.style.top = '-9999px';
          div.style.opacity = '0';
          div.style.pointerEvents = 'none';
          document.body.appendChild(div);
        }
        if (!window.YT?.Player) {
          resolve();
          return;
        }
        this.ytPlayer = new window.YT.Player('hyte-yt-player', {
          height: 1,
          width: 1,
          playerVars: {
            autoplay: 0,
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
              if (this.muted) e.target.mute();
              resolve();
            },
            onStateChange: (e) => {
              if (this.mode !== 'youtube') return;
              const PS = window.YT?.PlayerState;
              if (!PS) return;
              if (e.data === PS.PLAYING) {
                this.callbacks?.onStateChange(true);
                try {
                  const cur = this.ytPlayer?.getCurrentTime() || 0;
                  const dur = this.ytPlayer?.getDuration() || 0;
                  if (dur > 0) this.callbacks?.onTimeUpdate(cur, dur);
                } catch {
                  // ignore
                }
                this.startYtPoller();
              } else if (e.data === PS.PAUSED) {
                this.callbacks?.onStateChange(false);
                this.stopYtPoller();
              } else if (e.data === PS.ENDED) {
                this.stopYtPoller();
                this.callbacks?.onEnded();
              }
            },
            onError: () => {
              if (this.mode !== 'youtube') return;
              this.stopYtPoller();
              const fallbackStream = this.activeTrackRef?.streamUrl;
              if (fallbackStream) {
                void this.startHtml5Stream(fallbackStream, 0, true);
                this.callbacks?.onError('YouTube embed restricted — playing fallback audio preview');
                return;
              }
              this.callbacks?.onStateChange(false);
              this.callbacks?.onError('YouTube stream blocked playback; try another search match');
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
    });

    return this.ytLoadingPromise;
  }

  private startYtPoller() {
    this.stopYtPoller();
    this.ytPollTimer = setInterval(() => {
      if (this.mode !== 'youtube' || !this.ytPlayer) return;
      try {
        const cur = this.ytPlayer.getCurrentTime() || 0;
        const dur = this.ytPlayer.getDuration() || 0;
        if (dur > 0) {
          this.callbacks?.onTimeUpdate(cur, dur);
        }
      } catch {
        // ignore transient player read
      }
    }, 100);
  }

  private stopYtPoller() {
    if (this.ytPollTimer) {
      clearInterval(this.ytPollTimer);
      this.ytPollTimer = null;
    }
  }

  public async playTrack(track: Track, startTime = 0, autoplay = true): Promise<void> {
    this.stopCurrent();
    this.activeTrackRef = track;

    // Prefer full-length YouTube IFrame playback when track has a YouTube videoId
    if (track.youtubeVideoId) {
      this.mode = 'youtube';
      await this.loadYouTubeIframeApi();
      if (this.mode !== 'youtube' || !this.ytPlayer) {
        // Fallback to streamUrl if YT iframe unavailable
        if (track.streamUrl) {
          await this.startHtml5Stream(track.streamUrl, startTime, autoplay);
        } else {
          this.callbacks?.onError('YouTube player unavailable in this session');
        }
        return;
      }

      this.ytPlayer.setVolume(Math.round(this.volume * 100));
      if (this.muted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();

      this.ytPlayer.loadVideoById(track.youtubeVideoId, startTime);
      if (!autoplay) {
        setTimeout(() => this.ytPlayer?.pauseVideo(), 150);
      }
      return;
    }

    if (track.streamUrl) {
      await this.startHtml5Stream(track.streamUrl, startTime, autoplay);
      return;
    }

    this.mode = 'none';
    this.callbacks?.onStateChange(false);
    this.callbacks?.onError(`No live audio preview available for "${track.title}"`);
  }

  private async startHtml5Stream(streamUrl: string, startTime: number, autoplay: boolean) {
    const audio = this.ensureHtmlAudio();
    if (!audio) return;

    this.mode = 'html5';
    this.ensureAnalyser(audio);
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    const proxied = `/api/audio-proxy?url=${encodeURIComponent(streamUrl)}`;
    this.currentStreamFallbackUrl = streamUrl;
    audio.crossOrigin = 'anonymous';
    audio.volume = this.muted ? 0 : this.volume;
    audio.muted = this.muted;
    this.pendingSeek = startTime > 0 ? startTime : null;
    audio.src = proxied;

    if (autoplay) {
      try {
        await audio.play();
      } catch {
        // Autoplay may be blocked until user interaction
        this.callbacks?.onStateChange(false);
      }
    }
  }

  private stopCurrent() {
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
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // ignore
      }
    }
  }

  public async resume(): Promise<void> {
    if (this.mode === 'youtube' && this.ytPlayer) {
      this.ytPlayer.playVideo();
      return;
    }
    if (this.mode === 'html5' && this.audioEl) {
      if (this.audioCtx?.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      await this.audioEl.play().catch(() => {
        this.callbacks?.onError('Tap play again to resume live audio');
      });
    }
  }

  public pause(): void {
    if (this.mode === 'youtube' && this.ytPlayer) {
      this.ytPlayer.pauseVideo();
    } else if (this.mode === 'html5' && this.audioEl) {
      this.audioEl.pause();
    }
  }

  public seekTo(seconds: number): void {
    const safe = Math.max(0, seconds);
    if (this.mode === 'youtube' && this.ytPlayer) {
      this.ytPlayer.seekTo(safe, true);
      const dur = this.ytPlayer.getDuration() || this.activeTrackRef?.duration || 0;
      if (dur > 0) this.callbacks?.onTimeUpdate(safe, dur);
    } else if (this.mode === 'html5' && this.audioEl) {
      const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : safe;
      const clamped = Math.min(dur, safe);
      this.audioEl.currentTime = clamped;
      this.callbacks?.onTimeUpdate(clamped, dur);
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

  public getFrequencyBins(count = 24): number[] {
    if (this.mode === 'html5' && this.analyser && this.freqBuffer) {
      this.analyser.getByteFrequencyData(this.freqBuffer as Uint8Array<ArrayBuffer>);
      const out: number[] = [];
      const len = this.freqBuffer.length;
      for (let i = 0; i < count; i++) {
        const idx = Math.floor((i / count) * len);
        out.push(this.freqBuffer[idx] / 255);
      }
      return out;
    }
    return [];
  }
}

export const audioEngine = new LiveAudioEngine();
