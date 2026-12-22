import { useEffect, useRef, useState } from 'react';
import { getJayFrequencyData, subscribeJayPlayback } from './voicePlayback';
import { useAppStore } from '../lib/store';

export function JayCoreOrb() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [speaking, setSpeaking] = useState(false);
  const isStreaming = useAppStore((s) => s.streamState.isStreaming);

  const isTurbo = speaking || isStreaming;
  const turboRef = useRef(isTurbo);
  turboRef.current = isTurbo;

  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;

  const streamingRef = useRef(isStreaming);
  streamingRef.current = isStreaming;

  const bladeAngleRef = useRef(0);
  const bladeSpeedRef = useRef(0.00028);
  const lastFrameTimeRef = useRef<number | null>(null);

  useEffect(() => subscribeJayPlayback((playing) => setSpeaking(playing)), []);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;

    const render = (time: number) => {
      const dt = lastFrameTimeRef.current === null ? 16 : Math.min(50, time - lastFrameTimeRef.current);
      lastFrameTimeRef.current = time;

      // Accelerate faster and faster while Jay speaks or code/agents are generating; coast down when idle
      const idleSpeed = 0.00028;
      const maxTurboSpeed = 0.026; // ~4.1 revolutions/sec at peak spool-up
      if (turboRef.current) {
        const accel = 0.0000055 + bladeSpeedRef.current * 0.0012;
        bladeSpeedRef.current = Math.min(maxTurboSpeed, bladeSpeedRef.current + dt * accel);
      } else {
        bladeSpeedRef.current = Math.max(idleSpeed, bladeSpeedRef.current * Math.pow(0.994, dt));
      }
      bladeAngleRef.current = (bladeAngleRef.current - bladeSpeedRef.current * dt + Math.PI * 2) % (Math.PI * 2);

      const { width, height } = canvas;
      const cx = width / 2;
      const cy = height / 2 - 42;
      ctx.clearRect(0, 0, width, height);

      const spectrum = getJayFrequencyData();
      const energy = spectrum.length
        ? spectrum.reduce((sum, v) => sum + v, 0) / spectrum.length
        : 0;
      const turboBoost = (bladeSpeedRef.current - idleSpeed) / (maxTurboSpeed - idleSpeed);
      const pulse = turboRef.current
        ? energy / 9 + Math.sin(time / 110) * 6 + turboBoost * 4
        : Math.sin(time / 650) * 2.8;
      const r = 280 + pulse;

      // 1. Deep multi-stage radial holographic aura
      const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, r + 205);
      aura.addColorStop(0, 'rgba(185, 252, 255, 0.85)');
      aura.addColorStop(0.24, 'rgba(35, 215, 255, 0.62)');
      aura.addColorStop(0.55, 'rgba(12, 115, 255, 0.34)');
      aura.addColorStop(0.82, 'rgba(4, 48, 165, 0.14)');
      aura.addColorStop(1, 'rgba(2, 18, 46, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 205, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);

      // 2. Wide Outer HUD Dial, Tick Ring & End-Capped Perimeter Arc Brackets
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18;

      ctx.strokeStyle = 'rgba(110, 245, 255, 0.65)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(0, 0, r + 62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(75, 215, 255, 0.38)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 38, 0, Math.PI * 2);
      ctx.stroke();

      const bracketRadius = r + 98;
      ctx.strokeStyle = 'rgba(185, 252, 255, 0.96)';
      ctx.lineWidth = 3.2;
      const arcSegments: Array<[number, number]> = [
        [-0.48 * Math.PI, -0.14 * Math.PI],
        [-0.06 * Math.PI, 0.36 * Math.PI],
        [0.58 * Math.PI, 0.92 * Math.PI],
        [1.08 * Math.PI, 1.34 * Math.PI],
      ];

      arcSegments.forEach(([startA, endA]) => {
        ctx.beginPath();
        ctx.arc(0, 0, bracketRadius, startA, endA);
        ctx.stroke();

        [startA, endA].forEach((capA) => {
          const innerCap = bracketRadius - 9;
          const outerCap = bracketRadius + 9;
          ctx.beginPath();
          ctx.moveTo(Math.cos(capA) * innerCap, Math.sin(capA) * innerCap);
          ctx.lineTo(Math.cos(capA) * outerCap, Math.sin(capA) * outerCap);
          ctx.stroke();
        });
      });

      ctx.save();
      ctx.rotate(time / 16000);
      for (let i = 0; i < 120; i++) {
        const a = (i * Math.PI * 2) / 120;
        const isMajor = i % 6 === 0;
        const inner = r + (isMajor ? 32 : 45);
        const outer = r + 60;
        ctx.strokeStyle = isMajor ? 'rgba(235, 254, 255, 1)' : 'rgba(115, 238, 255, 0.65)';
        ctx.lineWidth = isMajor ? 2.3 : 1.25;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // 3. Base Deep-Blue Turbine Optic (Spools up faster & faster with high-RPM motion trails)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      const housingGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
      housingGrad.addColorStop(0, 'rgba(14, 91, 196, 0.94)');
      housingGrad.addColorStop(0.45, 'rgba(6, 43, 102, 0.96)');
      housingGrad.addColorStop(0.82, 'rgba(2, 18, 46, 0.98)');
      housingGrad.addColorStop(0.95, 'rgba(10, 68, 165, 0.96)');
      housingGrad.addColorStop(1, 'rgba(65, 185, 255, 0.95)');
      ctx.fillStyle = housingGrad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      const passes = turboBoost > 0.08 ? [0.16, 0.08, 0] : [0];
      passes.forEach((lag, passIdx) => {
        const isGhost = lag > 0;
        ctx.save();
        ctx.rotate(bladeAngleRef.current + lag * (0.4 + turboBoost * 1.4));
        if (isGhost) {
          ctx.globalAlpha = (0.14 + turboBoost * 0.22) * (passIdx === 0 ? 0.5 : 1);
        }
        const bladeCount = 11;
        for (let i = 0; i < bladeCount; i++) {
          const a = (i * Math.PI * 2) / bladeCount;
          ctx.save();
          ctx.rotate(a);
          const bladeGrad = ctx.createLinearGradient(r * 0.25, 0, r * 0.95, r * 0.35);
          bladeGrad.addColorStop(0, 'rgba(2, 18, 46, 0.92)');
          bladeGrad.addColorStop(0.52, 'rgba(6, 43, 102, 0.88)');
          bladeGrad.addColorStop(
            0.88,
            `rgba(${Math.round(14 + turboBoost * 55)}, ${Math.round(91 + turboBoost * 145)}, 255, 0.95)`
          );
          bladeGrad.addColorStop(
            1,
            `rgba(${Math.round(32 + turboBoost * 165)}, ${Math.round(130 + turboBoost * 120)}, 255, 0.98)`
          );
          ctx.fillStyle = bladeGrad;
          ctx.strokeStyle = `rgba(${Math.round(48 + turboBoost * 185)}, ${Math.round(155 + turboBoost * 95)}, 255, ${0.58 + turboBoost * 0.38})`;
          ctx.lineWidth = 1.4 + turboBoost * 1.1;
          ctx.beginPath();
          ctx.moveTo(r * 0.3, -10);
          ctx.quadraticCurveTo(r * 0.68, -36, r * 0.94, 14);
          ctx.lineTo(r * 0.88, 54);
          ctx.quadraticCurveTo(r * 0.62, 17, r * 0.3, 25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      });

      [0.36, 0.5, 0.64, 0.78, 0.9].forEach((scale, idx) => {
        ctx.strokeStyle =
          idx === 0 ? 'rgba(130, 215, 255, 0.75)' : 'rgba(38, 145, 245, 0.42)';
        ctx.lineWidth = idx === 0 ? 2.1 : 1.15;
        ctx.beginPath();
        ctx.arc(0, 0, r * scale, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.restore();

      // 4. Multi-Pass Holographic Geodesic Lattice & Wide Orbital Rings
      const drawHologramGeometry = (isBloomPass: boolean) => {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (isBloomPass) {
          ctx.filter = 'blur(8px)';
          ctx.globalAlpha = 0.75;
        }

        ctx.save();
        ctx.rotate(-0.14);
        [
          { rx: r * 1.48, ry: r * 0.38, lw: isBloomPass ? 6.0 : 2.8, alpha: 0.96 },
          { rx: r * 1.38, ry: r * 0.34, lw: isBloomPass ? 3.8 : 1.8, alpha: 0.75 },
          { rx: r * 1.26, ry: r * 0.29, lw: isBloomPass ? 2.4 : 1.3, alpha: 0.55 },
        ].forEach(({ rx, ry, lw, alpha }) => {
          ctx.strokeStyle = `rgba(185, 252, 255, ${alpha})`;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        });

        for (let i = 0; i < 6; i++) {
          const oa = time / 2000 + (i * Math.PI) / 3;
          const ox = Math.cos(oa) * (r * 1.48);
          const oy = Math.sin(oa) * (r * 0.38);
          const flare = ctx.createRadialGradient(ox, oy, 1, ox, oy, 22);
          flare.addColorStop(0, '#ffffff');
          flare.addColorStop(0.42, 'rgba(145, 248, 255, 0.9)');
          flare.addColorStop(1, 'rgba(0, 240, 255, 0)');
          ctx.fillStyle = flare;
          ctx.beginPath();
          ctx.arc(ox, oy, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        const rot = time / 6500;
        const geoRings = [
          { rad: r * 0.9, count: 12, offset: rot },
          { rad: r * 0.66, count: 6, offset: -rot * 1.3 },
          { rad: r * 0.42, count: 6, offset: rot * 1.8 },
          { rad: r * 0.2, count: 6, offset: -rot * 2.2 },
        ];

        const pts: Array<Array<[number, number]>> = geoRings.map((ring) =>
          Array.from({ length: ring.count }, (_, i) => {
            const a = (i * Math.PI * 2) / ring.count + ring.offset;
            return [Math.cos(a) * ring.rad, Math.sin(a) * ring.rad];
          })
        );

        ctx.strokeStyle = isBloomPass
          ? 'rgba(95, 238, 255, 0.95)'
          : 'rgba(215, 253, 255, 0.92)';
        ctx.lineWidth = isBloomPass ? 4.5 : 2.0;

        pts.forEach((layer, lIdx) => {
          layer.forEach(([x, y], i) => {
            const [nx, ny] = layer[(i + 1) % layer.length];
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(nx, ny);
            ctx.stroke();

            if (layer.length === 6) {
              const [ox, oy] = layer[(i + 2) % layer.length];
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(ox, oy);
              ctx.stroke();
            }

            if (lIdx < pts.length - 1) {
              const nextLayer = pts[lIdx + 1];
              const idx1 = Math.floor((i * nextLayer.length) / layer.length) % nextLayer.length;
              const idx2 = (idx1 + 1) % nextLayer.length;
              const [tx1, ty1] = nextLayer[idx1];
              const [tx2, ty2] = nextLayer[idx2];
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(tx1, ty1);
              ctx.moveTo(x, y);
              ctx.lineTo(tx2, ty2);
              ctx.stroke();
            }
          });
        });

        pts.flat().forEach(([x, y], idx) => {
          const nodeRad = idx < 12 ? 13 : 9.5;
          const nodeGlow = ctx.createRadialGradient(x, y, 1, x, y, nodeRad * 1.9);
          nodeGlow.addColorStop(0, '#ffffff');
          nodeGlow.addColorStop(0.38, 'rgba(175, 252, 255, 0.92)');
          nodeGlow.addColorStop(0.72, 'rgba(35, 210, 255, 0.45)');
          nodeGlow.addColorStop(1, 'rgba(0, 220, 255, 0)');
          ctx.fillStyle = nodeGlow;
          ctx.beginPath();
          ctx.arc(x, y, nodeRad * 1.9, 0, Math.PI * 2);
          ctx.fill();
        });

        const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 92 + pulse);
        coreGrad.addColorStop(0, '#ffffff');
        coreGrad.addColorStop(0.26, 'rgba(235, 254, 255, 0.98)');
        coreGrad.addColorStop(0.55, 'rgba(75, 232, 255, 0.65)');
        coreGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 92 + pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      };

      drawHologramGeometry(true);
      drawHologramGeometry(false);

      ctx.save();
      ctx.shadowColor = '#38f6ff';
      ctx.shadowBlur = 22;
      ctx.strokeStyle = 'rgba(215, 253, 255, 0.98)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 5. 6 Radial 3D HUD Callout Lines
      const callouts: Array<{
        angleDeg: number;
        text: string;
        side: 'left' | 'right';
        shelfLen: number;
      }> = [
        { angleDeg: -116, text: 'JVMAI // CORE // STATUS: ATTESTED', side: 'left', shelfLen: 230 },
        { angleDeg: -64, text: 'AI NEURAL SINGULARITY: ACTIVE', side: 'right', shelfLen: 220 },
        { angleDeg: -146, text: 'CORE STATUS: ATTESTED', side: 'left', shelfLen: 165 },
        { angleDeg: -34, text: 'TEE // ENCLAVE LINK', side: 'right', shelfLen: 155 },
        { angleDeg: 142, text: 'SYNC: 100% SECURE', side: 'left', shelfLen: 155 },
        { angleDeg: 38, text: 'SYS // ACTIVE AGENTS: 04', side: 'right', shelfLen: 185 },
      ];

      ctx.save();
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(185, 251, 255, 0.96)';
      ctx.lineWidth = 1.75;
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';

      callouts.forEach(({ angleDeg, text, side, shelfLen }) => {
        const rad = (angleDeg * Math.PI) / 180;
        const dir = side === 'left' ? -1 : 1;

        const startR = r + 52;
        const elbowR = r + 112;

        const startX = Math.cos(rad) * startR;
        const startY = Math.sin(rad) * startR;
        const elbowX = Math.cos(rad) * elbowR;
        const elbowY = Math.sin(rad) * elbowR;
        const endX = elbowX + dir * shelfLen;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(endX, elbowY);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(startX, startY, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(240, 255, 255, 1)';
        ctx.textAlign = side === 'left' ? 'right' : 'left';
        ctx.fillText(text, elbowX + dir * 8, elbowY - 7);
      });
      ctx.restore();

      ctx.restore();

      // 6. Live FFT-Bin Voice Equalizer Ribbon + Status Label
      const waveY = height - 24;
      const waveW = 900;
      const startWaveX = cx - waveW / 2;

      ctx.save();
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = speakingRef.current ? 18 : 12;
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = speakingRef.current ? '#ffffff' : 'rgba(225, 253, 255, 0.98)';
      ctx.textAlign = 'center';
      ctx.fillText(
        speakingRef.current
          ? 'JVMAI // CORE // JAY VOICE STREAM [TRANSMITTING]'
          : streamingRef.current
            ? 'JVMAI // CORE // SYNTHESIS ENGINE [ACTIVE]'
            : 'JVMAI // CORE // VOICE STREAM',
        cx,
        waveY - 24
      );

      const sampleVoiceAmp = (norm: number, freq: number, speed: number, scale: number) => {
        const envelope = Math.pow(Math.sin(norm * Math.PI), 1.3);
        const carrier = Math.abs(Math.sin(norm * waveW * freq + time / speed));

        if (!speakingRef.current || spectrum.length === 0) {
          return 11 * scale * envelope * carrier;
        }

        const distFromCenter = Math.abs(norm - 0.5) * 2;
        const binIndex = Math.min(
          spectrum.length - 1,
          Math.floor(distFromCenter * (spectrum.length * 0.7))
        );
        const binEnergy = (spectrum[binIndex] ?? 0) / 255;
        const dynamicAmp = (10 + binEnergy * 42) * scale * envelope;
        return dynamicAmp * (0.35 + 0.65 * carrier);
      };

      [
        { freq: 0.068, speed: 150, scale: 1.0, alpha: 0.95 },
        { freq: 0.044, speed: -200, scale: 0.72, alpha: 0.6 },
      ].forEach(({ freq, speed, scale, alpha }) => {
        ctx.beginPath();
        for (let x = 0; x <= waveW; x += 3) {
          const norm = x / waveW;
          const amp = sampleVoiceAmp(norm, freq, speed, scale);
          const y = waveY - amp;
          if (x === 0) ctx.moveTo(startWaveX + x, y);
          else ctx.lineTo(startWaveX + x, y);
        }
        for (let x = waveW; x >= 0; x -= 3) {
          const norm = x / waveW;
          const amp = sampleVoiceAmp(norm, freq, speed, scale);
          const y = waveY + amp;
          ctx.lineTo(startWaveX + x, y);
        }
        ctx.closePath();

        const waveFill = ctx.createLinearGradient(startWaveX, waveY, startWaveX + waveW, waveY);
        waveFill.addColorStop(0, 'rgba(0, 240, 255, 0)');
        waveFill.addColorStop(0.22, `rgba(56, 225, 255, ${0.58 * alpha})`);
        waveFill.addColorStop(0.5, `rgba(235, 254, 255, ${0.96 * alpha})`);
        waveFill.addColorStop(0.78, `rgba(56, 225, 255, ${0.58 * alpha})`);
        waveFill.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = waveFill;
        ctx.fill();

        ctx.strokeStyle = `rgba(225, 254, 255, ${alpha})`;
        ctx.lineWidth = speakingRef.current ? 2.0 : 1.7;
        ctx.stroke();
      });

      ctx.restore();

      frame = requestAnimationFrame(render);
    };

    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className={`jay-core-orb ${isTurbo ? 'jay-speaking' : ''}`}>
      <canvas ref={ref} width={1340} height={820} aria-hidden="true" />
      <div className="orb-voice-label">JVMAI // CORE // VOICE STREAM</div>
    </div>
  );
}
