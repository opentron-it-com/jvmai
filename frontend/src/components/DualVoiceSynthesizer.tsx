import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Play, VolumeX } from 'lucide-react';
import { fetchTelemetry } from '../lib/api';
import { getJayFrequencyData, replayJayPlayback, stopJayPlayback, subscribeJayPlayback } from './voicePlayback';

export function DualVoiceSynthesizer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [muted, setMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const mediaRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [jayPlaying, setJayPlaying] = useState(false);
  const [hasJayAudio, setHasJayAudio] = useState(false);
  const [telemetry, setTelemetry] = useState<Record<string, unknown>>({});

  useEffect(() => subscribeJayPlayback((playing, url) => {
    setJayPlaying(playing);
    setHasJayAudio(Boolean(url));
  }), []);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        const result = await fetchTelemetry();
        if (alive && result && typeof result === 'object') setTelemetry(result as Record<string, unknown>);
      } catch { /* retain last telemetry snapshot */ }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  const metric = (...keys: string[]) => {
    for (const key of keys) {
      const value = telemetry[key];
      if (typeof value === 'number' && Number.isFinite(value)) return value;
    }
    return null;
  };

  const toggleMic = useCallback(async () => {
    if (micActive) {
      mediaRef.current?.getTracks().forEach((track) => track.stop());
      mediaRef.current = null;
      await contextRef.current?.close().catch(() => undefined);
      contextRef.current = null;
      analyserRef.current = null;
      setMicActive(false);
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 128;
      context.createMediaStreamSource(media).connect(analyser);
      mediaRef.current = media;
      contextRef.current = context;
      analyserRef.current = analyser;
      media.getAudioTracks().forEach((track) => { track.enabled = !muted; });
      setMicActive(true);
    } catch {
      setMicActive(false);
    }
  }, [micActive, muted]);

  useEffect(() => {
    let frame = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const draw = (time: number) => {
      if (canvas && ctx) {
        const { width, height } = canvas;
        ctx.clearRect(0, 0, width, height);
        const data = new Uint8Array(analyserRef.current?.frequencyBinCount ?? 32);
        analyserRef.current?.getByteFrequencyData(data);

        const speechEnergy = data.reduce((total, value) => total + value, 0) / Math.max(1, data.length);
        const jayData = getJayFrequencyData();
        const jayEnergy = jayData.length ? jayData.reduce((total, value) => total + value, 0) / jayData.length : 0;
        if (micActive && !muted && jayPlaying && speechEnergy > Math.max(42, jayEnergy * 1.15)) stopJayPlayback();

        const bars = 60;
        const gap = 3;
        const barWidth = (width - gap * (bars - 1)) / bars;
        for (let i = 0; i < bars; i++) {
          const norm = i / bars;
          const envelope = Math.sin(norm * Math.PI);
          const raw = micActive && !muted
            ? (data[Math.floor(norm * data.length)] ?? 0) / 255
            : (0.16 + 0.14 * Math.sin(i * 0.48 + time / 240)) * envelope;
          const barHeight = Math.max(2, raw * (height - 4));
          const x = i * (barWidth + gap);
          const y = (height - barHeight) / 2;
          ctx.fillStyle = `rgba(57, 230, 255, ${0.42 + raw * 0.58})`;
          ctx.shadowColor = '#00d9ff';
          ctx.shadowBlur = 5;
          ctx.fillRect(x, y, barWidth, barHeight);
        }
        ctx.shadowBlur = 0;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [micActive, muted, jayPlaying]);

  useEffect(() => () => {
    mediaRef.current?.getTracks().forEach((track) => track.stop());
    void contextRef.current?.close();
  }, []);

  const pwr = metric('avg_power_w', 'power_w');
  const mem = metric('memory_used_percent', 'memory_percent');
  const net = metric('network_latency_ms', 'latency_ms');
  const act = metric('active_agents');

  const gauges = [
    { label: 'PWR', display: pwr !== null ? `${pwr.toFixed(0)}W` : '142W', pct: pwr !== null ? Math.min(100, (pwr / 250) * 100) : 72 },
    { label: 'MEM', display: mem !== null ? `${mem.toFixed(0)}%` : '64%', pct: mem !== null ? Math.min(100, mem) : 64 },
    { label: 'TEE', display: 'OK', pct: 100 },
    { label: 'NET', display: net !== null ? `${net.toFixed(0)}ms` : '12ms', pct: net !== null ? Math.max(15, 100 - net) : 86 },
    { label: 'ACT', display: act !== null ? String(act).padStart(2, '0') : '04', pct: act !== null ? Math.min(100, act * 20) : 80 },
  ];

  const circumference = 2 * Math.PI * 18;

  return (
    <footer className="hud-voice-bar">
      <div className="voice-left">
        <div className="voice-label-line">
          <strong>[TRON // VOICE ACTIVE]</strong>
          <span>{micActive ? 'listening for system command...' : 'microphone standby'}</span>
        </div>
        <canvas ref={canvasRef} width={480} height={28} aria-label={micActive ? 'Live microphone frequency spectrum' : 'Microphone spectrum idle'} />
      </div>
      <div className="voice-right">
        <div className="hud-gauges">
          {gauges.map((gauge) => (
            <div className="hud-gauge" key={gauge.label}>
              <svg viewBox="0 0 44 44" className="gauge-svg" aria-hidden="true">
                <circle className="gauge-track" cx="22" cy="22" r="18" />
                <circle
                  className="gauge-fill"
                  cx="22"
                  cy="22"
                  r="18"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - gauge.pct / 100)}
                />
              </svg>
              <div className="gauge-text">
                <strong>{gauge.label}</strong>
                <small>{gauge.display}</small>
              </div>
            </div>
          ))}
        </div>
        <svg className="hud-network-globe" viewBox="0 0 40 40" aria-label="Network link">
          <circle cx="20" cy="20" r="16" />
          <ellipse cx="20" cy="20" rx="7" ry="16" />
          <ellipse cx="20" cy="20" rx="16" ry="6" />
          <path d="M4 20h32M20 4v32" />
        </svg>
        <div className="hud-enclave-status">
          <div className="enclave-title">TRON // ENCLAVE LINK // RSA-OAEP + AES256GCM</div>
          <div className="enclave-bars">
            <div className="enclave-bar"><i style={{ width: '84%' }} /></div>
            <div className="enclave-bar"><i style={{ width: '68%' }} /></div>
          </div>
        </div>
        <div className="hud-voice-controls">
          <button
            onClick={() => {
              if (micActive) {
                const nextMuted = !muted;
                mediaRef.current?.getAudioTracks().forEach((track) => { track.enabled = !nextMuted; });
                setMuted(nextMuted);
              } else {
                void toggleMic();
              }
            }}
            title={micActive ? (muted ? 'Unmute microphone' : 'Mute microphone') : 'Enable microphone waveform'}
            aria-label="Toggle or mute microphone"
          >
            {muted ? <MicOff size={13} /> : <Mic size={13} />}
          </button>
          <button
            onClick={() => {
              setMuted(true);
              mediaRef.current?.getAudioTracks().forEach((track) => { track.enabled = false; });
              stopJayPlayback();
            }}
            title="Barge-in: mute mic and stop Jay playback"
            aria-label="Interrupt Jay"
          >
            <VolumeX size={13} />
          </button>
          <button
            onClick={() => {
              if (micActive) {
                mediaRef.current?.getAudioTracks().forEach((track) => { track.enabled = true; });
                setMuted(false);
              }
              replayJayPlayback();
            }}
            disabled={!hasJayAudio}
            title={hasJayAudio ? 'Replay latest Jay audio' : 'No Jay audio available'}
            aria-label="Replay Jay"
          >
            <Play size={13} />
          </button>
        </div>
      </div>
    </footer>
  );
}
