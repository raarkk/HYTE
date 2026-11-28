// Real Web Audio onset-energy BPM detector for live audio streams when upstream omits BPM

export async function detectRealBpmFromStream(streamUrl: string): Promise<number | null> {
  if (typeof window === 'undefined' || !streamUrl) return null;
  try {
    const res = await fetch(`/api/audio-proxy?url=${encodeURIComponent(streamUrl)}`);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    await ctx.close().catch(() => {});

    // Downsample mono energy in 20ms frames (50 Hz envelope) across first 25 seconds
    const sampleRate = audioBuffer.sampleRate;
    const channelData = audioBuffer.getChannelData(0);
    const frameSize = Math.max(1, Math.floor(sampleRate * 0.02)); // 20ms
    const maxSamples = Math.min(channelData.length, sampleRate * 25);
    const frameCount = Math.floor(maxSamples / frameSize);
    if (frameCount < 150) return null;

    const energy = new Float32Array(frameCount);
    for (let f = 0; f < frameCount; f++) {
      let sum = 0;
      const offset = f * frameSize;
      for (let i = 0; i < frameSize; i++) {
        const v = channelData[offset + i];
        sum += v * v;
      }
      energy[f] = Math.sqrt(sum / frameSize);
    }

    // Half-wave rectified onset flux (positive energy increases)
    const flux = new Float32Array(frameCount);
    for (let f = 1; f < frameCount; f++) {
      const diff = energy[f] - energy[f - 1];
      flux[f] = diff > 0 ? diff : 0;
    }

    // Autocorrelation across tempo lags corresponding to 72..172 BPM (50 frames/sec)
    let bestBpm = 0;
    let bestScore = -1;
    const fps = 50;

    for (let bpm = 72; bpm <= 172; bpm++) {
      const lagFrames = (60 / bpm) * fps;
      let score = 0;
      const lagInt = Math.round(lagFrames);
      for (let f = lagInt; f < frameCount; f++) {
        score += flux[f] * flux[f - lagInt];
      }
      // Harmonic reinforcement at 2x lag
      const lag2 = lagInt * 2;
      if (lag2 < frameCount) {
        for (let f = lag2; f < frameCount; f++) {
          score += 0.5 * flux[f] * flux[f - lag2];
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestBpm = bpm;
      }
    }

    return bestScore > 0 && bestBpm >= 72 ? bestBpm : null;
  } catch {
    return null;
  }
}
