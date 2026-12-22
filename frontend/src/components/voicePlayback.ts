let activePlayer: HTMLAudioElement | null = null;
let activeUrl = '';
const listeners = new Set<(playing: boolean, url: string) => void>();
let outputContext: AudioContext | null = null;
let outputAnalyser: AnalyserNode | null = null;
let synthSpeaking = false;

function notify(playing: boolean) {
  listeners.forEach((listener) => listener(playing, activeUrl));
}

export function registerJayPlayer(
  player: HTMLAudioElement,
  url: string,
  onComplete?: () => void
) {
  if (activeUrl && activeUrl !== url && activeUrl.startsWith('blob:')) {
    URL.revokeObjectURL(activeUrl);
  }
  activePlayer?.pause();
  activePlayer = player;
  activeUrl = url;

  try {
    if (!outputContext || outputContext.state === 'closed') {
      outputContext = new AudioContext();
      outputAnalyser = outputContext.createAnalyser();
      outputAnalyser.fftSize = 128;
      outputAnalyser.smoothingTimeConstant = 0.72;
    }
    const source = outputContext.createMediaElementSource(player);
    source.connect(outputAnalyser!);
    outputAnalyser!.connect(outputContext.destination);
  } catch {
    // An audio element can only be connected to one MediaElementAudioSourceNode,
    // or AudioContext may be restricted; fall back to standard element playback.
  }

  player.onplay = () => {
    void outputContext?.resume();
    notify(true);
  };
  player.onpause = () => notify(false);
  player.onended = () => {
    notify(false);
    onComplete?.();
  };
  player.onerror = () => {
    notify(false);
    onComplete?.();
  };

  notify(false);
}

export function speakWithJayFallback(text: string, onComplete?: () => void) {
  if (typeof window === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
    onComplete?.();
    return;
  }
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/J\s+V\s+M\s+A\s+I/g, 'JVMAI');
  const utterance = new SpeechSynthesisUtterance(cleanText);

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => /Andrew|Brian|Guy|Ryan|Christopher|Daniel|Google UK English Male/i.test(v.name) && v.lang.startsWith('en')) ||
    voices.find((v) => v.lang.startsWith('en'));
  if (preferred) utterance.voice = preferred;

  utterance.onstart = () => {
    synthSpeaking = true;
    notify(true);
  };
  utterance.onend = () => {
    synthSpeaking = false;
    notify(false);
    onComplete?.();
  };
  utterance.onerror = () => {
    synthSpeaking = false;
    notify(false);
    onComplete?.();
  };
  window.speechSynthesis.speak(utterance);
}

export function getJayFrequencyData(): Uint8Array {
  if (outputAnalyser && activePlayer && !activePlayer.paused) {
    const values = new Uint8Array(outputAnalyser.frequencyBinCount);
    outputAnalyser.getByteFrequencyData(values);
    return values;
  }

  if (synthSpeaking) {
    const bins = new Uint8Array(64);
    const t = performance.now() / 1000;
    const syllableEnvelope = Math.max(0.15, Math.sin(t * 14) * 0.5 + 0.5);
    for (let i = 0; i < bins.length; i++) {
      const formant = Math.exp(-Math.pow((i - 14) / 16, 2));
      const shimmer = 0.65 + 0.35 * Math.sin(t * 23 + i * 0.7);
      bins[i] = Math.min(255, Math.floor(215 * formant * syllableEnvelope * shimmer));
    }
    return bins;
  }

  return new Uint8Array(0);
}

export function stopJayPlayback() {
  if (synthSpeaking && typeof window !== 'undefined') {
    window.speechSynthesis.cancel();
    synthSpeaking = false;
  }
  if (activePlayer) {
    activePlayer.pause();
    activePlayer.currentTime = 0;
  }
  notify(false);
}

export function replayJayPlayback() {
  if (activePlayer) {
    activePlayer.currentTime = 0;
    void activePlayer.play().catch(() => undefined);
  }
}

export function subscribeJayPlayback(listener: (playing: boolean, url: string) => void) {
  listeners.add(listener);
  listener((!!activePlayer && !activePlayer.paused) || synthSpeaking, activeUrl);
  return () => {
    listeners.delete(listener);
  };
}
