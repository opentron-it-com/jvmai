import { useState, useCallback, useRef, useEffect } from 'react';
import { fetchSpeechHealth, transcribeVoiceTurn, type VoiceTranscriptResult } from '../lib/api';

export type SpeechState = 'idle' | 'recording' | 'transcribing' | 'processing';
type VoiceHandler = (result: VoiceTranscriptResult) => void;

const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_MS = 400;
const SILENCE_TIMEOUT_MS = 1100;
const MIN_SPEECH_MS = 450;
const SPEECH_RMS_THRESHOLD = 0.015;

function downsampleTo16k(buffer: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) return buffer;
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outLength = Math.floor(buffer.length / ratio);
  const result = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), buffer.length);
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += buffer[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : buffer[start] ?? 0;
  }
  return result;
}

function encodePcmWav(chunks: Float32Array[], sampleRate: number): Blob {
  let totalSamples = 0;
  for (const chunk of chunks) totalSamples += chunk.length;

  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export function useSpeech() {
  const [state, setState] = useState<SpeechState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeRef = useRef(false);
  const sessionRef = useRef(0);
  const handlerRef = useRef<VoiceHandler | null>(null);

  const stopHandsFree = useCallback(() => {
    sessionRef.current += 1;
    activeRef.current = false;
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== 'closed') void context.close();
    setState('idle');
  }, []);

  const startHandsFree = useCallback(async (onVoiceTurn: VoiceHandler): Promise<void> => {
    if (activeRef.current) return;
    handlerRef.current = onVoiceTurn;
    const session = ++sessionRef.current;
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this runtime.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (sessionRef.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      if (context.state === 'suspended') await context.resume();

      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      activeRef.current = true;

      const preRollMaxSamples = Math.round((TARGET_SAMPLE_RATE * PRE_ROLL_MS) / 1000);
      let preRollChunks: Float32Array[] = [];
      let preRollSampleCount = 0;

      let recordedChunks: Float32Array[] = [];
      let isCapturing = false;
      let speechStart = 0;
      let silenceStart = 0;
      let sending = false;

      processor.onaudioprocess = (event) => {
        if (!activeRef.current || sending || sessionRef.current !== session) return;
        const raw = event.inputBuffer.getChannelData(0);
        const pcm16k = downsampleTo16k(raw, context.sampleRate);

        let energy = 0;
        for (let i = 0; i < pcm16k.length; i++) energy += pcm16k[i] * pcm16k[i];
        const rms = Math.sqrt(energy / pcm16k.length);
        const now = Date.now();

        if (!isCapturing) {
          preRollChunks.push(pcm16k);
          preRollSampleCount += pcm16k.length;
          while (preRollSampleCount > preRollMaxSamples && preRollChunks.length > 1) {
            const removed = preRollChunks.shift();
            if (removed) preRollSampleCount -= removed.length;
          }

          if (rms > SPEECH_RMS_THRESHOLD) {
            isCapturing = true;
            speechStart = now;
            silenceStart = 0;
            recordedChunks = [...preRollChunks];
            preRollChunks = [];
            preRollSampleCount = 0;
            setState('recording');
          }
        } else {
          recordedChunks.push(pcm16k);
          if (rms > SPEECH_RMS_THRESHOLD) {
            silenceStart = 0;
          } else {
            if (!silenceStart) silenceStart = now;
            if (now - silenceStart > SILENCE_TIMEOUT_MS) {
              const duration = now - speechStart;
              const chunksToSend = recordedChunks;
              recordedChunks = [];
              isCapturing = false;
              silenceStart = 0;

              if (duration < MIN_SPEECH_MS) {
                setState('idle');
                return;
              }

              sending = true;
              setState('transcribing');
              const wavBlob = encodePcmWav(chunksToSend, TARGET_SAMPLE_RATE);

              transcribeVoiceTurn(wavBlob, 'voice.wav')
                .then((result) => {
                  if (sessionRef.current !== session) return;
                  stopHandsFree();
                  handlerRef.current?.(result);
                })
                .catch((cause) => {
                  if (sessionRef.current !== session) return;
                  sending = false;
                  const msg = cause instanceof Error ? cause.message : 'Voice request failed.';
                  if (msg.toLowerCase().includes('no speech')) {
                    setState('idle');
                  } else {
                    setError(msg);
                    setState('idle');
                  }
                });
            }
          }
        }
      };

      source.connect(processor);
      processor.connect(context.destination);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Microphone access failed.');
      stopHandsFree();
    }
  }, [stopHandsFree]);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const health = await fetchSpeechHealth();
        if (!mounted) return;
        setAvailable(health.available ?? false);
        if (health.available) return;
      } catch {
        if (!mounted) return;
        setAvailable(false);
      }
      if (mounted) timer = setTimeout(check, 3000);
    };
    void check();
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
      stopHandsFree();
    };
  }, [stopHandsFree]);

  return { state, error, available, startHandsFree, stopHandsFree };
}
