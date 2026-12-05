type Check = { finish: (durationMs: number) => string | undefined; close: () => void };

export function getChangaVoiceHint(durationMs: number, samples: number, audible: number) {
  if (durationMs < 850) return 'This take is very short. Try recording the full prompt.';
  if (samples >= 8 && audible < 3) return 'No clear sound detected. Listen back or record again.';
  return undefined;
}

/** Measure the mic locally. No clip is decoded, stored, or sent by this check. */
export function startChangaVoiceCheck(stream: MediaStream): Check {
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let samples = 0;
  let audible = 0;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(interval);
    source?.disconnect();
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }
  try {
    const Constructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Constructor) {
      context = new Constructor();
      const activeContext = context;
      source = activeContext.createMediaStreamSource(stream);
      const analyzer = activeContext.createAnalyser();
      analyzer.fftSize = 1024;
      source.connect(analyzer);
      const frame = new Float32Array(analyzer.fftSize);
      void activeContext.resume().catch(() => undefined);
      interval = setInterval(() => {
        if (activeContext.state !== 'running') return;
        analyzer.getFloatTimeDomainData(frame);
        let mean = 0;
        for (const value of frame) mean += value;
        mean /= frame.length;
        let power = 0;
        for (const value of frame) power += (value - mean) ** 2;
        if (Math.sqrt(power / frame.length) >= 0.012) audible++;
        samples++;
      }, 65);
    }
  } catch {
    // Signal analysis is advisory. A recorder can still work without Web Audio.
    close();
  }
  return {
    finish(durationMs) {
      const hint = getChangaVoiceHint(durationMs, samples, audible);
      close();
      return hint;
    },
    close,
  };
}
