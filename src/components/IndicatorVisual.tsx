import React from 'react';
import { ChainState, ToolId } from '../data/presets';
import { LiveMetrics } from '../audio/dspEngine';

interface IndicatorVisualProps {
  toolId: ToolId;
  chain: ChainState;
  metrics: LiveMetrics;
  size?: 'compact' | 'normal' | 'enlarged';
}

export const IndicatorVisual: React.FC<IndicatorVisualProps> = ({
  toolId,
  chain,
  metrics,
  size = 'normal',
}) => {
  const wrapClass =
    size === 'compact'
      ? 'viz-wrap viz-wrap-compact'
      : size === 'enlarged'
      ? 'viz-wrap viz-wrap-enlarged'
      : 'viz-wrap';

  const hasSignal = metrics.hasSignal;

  // Helper to get active status
  const isToolActive =
    toolId === 'lufs'
      ? true
      : (chain[toolId] as { active: boolean; bypass: boolean }).active &&
        !(chain[toolId] as { active: boolean; bypass: boolean }).bypass;

  const renderSvg = () => {
    switch (toolId) {
      case 'eq': {
        const subY = 100 - chain.eq.sub * 4.5;
        const lowY = 100 - chain.eq.low * 4.5;
        const midY = 100 - chain.eq.mid * 4.5;
        const highY = 100 - chain.eq.high * 4.5;
        const airY = 100 - chain.eq.air * 4.5;
        const eqPath = `M20 ${subY} C70 ${subY}, 95 ${lowY}, 140 ${lowY} C175 ${midY}, 215 ${midY}, 250 ${highY} C285 ${highY}, 315 ${airY}, 340 ${airY}`;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id={`eqGrad-${size}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <g stroke="var(--grid-line)" strokeWidth="1">
              <line x1="20" y1="50" x2="340" y2="50" />
              <line x1="20" y1="100" x2="340" y2="100" strokeDasharray="3 3" />
              <line x1="20" y1="150" x2="340" y2="150" />
              <line x1="90" y1="20" x2="90" y2="180" />
              <line x1="180" y1="20" x2="180" y2="180" />
              <line x1="270" y1="20" x2="270" y2="180" />
            </g>
            {/* Real-time original vs processed spectrum bars in background */}
            {hasSignal && (
              <g opacity="0.38">
                {metrics.origSpectrum.slice(0, 24).map((v, i) => (
                  <rect
                    key={`o-${i}`}
                    className="layer-orig"
                    x={24 + i * 13}
                    y={180 - v * 130}
                    width="5"
                    height={v * 130}
                    rx="2"
                    fill="var(--orig-stroke)"
                  />
                ))}
                {metrics.newSpectrum.slice(0, 24).map((v, i) => (
                  <rect
                    key={`n-${i}`}
                    className="layer-new"
                    x={29 + i * 13}
                    y={180 - v * 130}
                    width="5"
                    height={v * 130}
                    rx="2"
                    fill="var(--accent)"
                  />
                ))}
              </g>
            )}
            <line className="layer-orig" x1="20" y1="100" x2="340" y2="100" stroke="var(--orig-stroke)" strokeWidth="2" strokeDasharray="5 4" />
            <g className="layer-new" opacity={isToolActive ? 1 : 0.35}>
              <path fill={`url(#eqGrad-${size})`} d={`${eqPath} L340 180 L20 180 Z`} />
              <path fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" d={eqPath} />
              <circle cx="45" cy={subY} r="4" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
              <circle cx="115" cy={lowY} r="4" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="2" />
              <circle cx="185" cy={midY} r="4" fill="var(--bg-surface)" stroke="var(--accent-2)" strokeWidth="2" />
              <circle cx="255" cy={highY} r="4" fill="var(--bg-surface)" stroke="var(--success)" strokeWidth="2" />
              <circle cx="325" cy={airY} r="4" fill="var(--bg-surface)" stroke="var(--warning)" strokeWidth="2" />
            </g>
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9">
              <text x="24" y="192">80Hz</text>
              <text x="170" y="192">1.2kHz</text>
              <text x="308" y="192">12kHz</text>
            </g>
          </svg>
        );
      }

      case 'comp': {
        const grDb = Math.abs(metrics.compGrDb);
        const grPx = Math.min(114, (grDb / 12) * 114);
        const thrX = 28 + Math.max(0, Math.min(1, (chain.comp.threshold + 40) / 40)) * 160;
        const thrY = 170 - Math.max(0, Math.min(1, (chain.comp.threshold + 40) / 40)) * 150;
        const endY = thrY - (188 - thrX) / Math.max(1, chain.comp.ratio);
        const levelNorm = hasSignal ? Math.min(1, metrics.peak) : 0;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <g stroke="var(--grid-line)" strokeWidth="1">
              <rect x="28" y="20" width="160" height="150" rx="6" fill="none" />
              <line x1="28" y1="170" x2="188" y2="20" strokeDasharray="4 4" />
              <line x1="28" y1="95" x2="188" y2="95" />
              <line x1="108" y1="20" x2="108" y2="170" />
            </g>
            <line className="layer-orig" x1="28" y1="170" x2="188" y2="20" stroke="var(--orig-stroke)" strokeWidth="2" strokeDasharray="5 4" />
            <g className="layer-new" opacity={isToolActive ? 1 : 0.35}>
              <path d={`M28 170 L${thrX} ${thrY} L188 ${Math.max(20, endY)}`} fill="none" stroke="#A78BFA" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx={28 + levelNorm * 150} cy={170 - levelNorm * 135} r="5" fill="var(--warning)" stroke="#fff" strokeWidth="1.5" />
            </g>
            <text x="214" y="36" fill="var(--text-secondary)" fontFamily="ui-monospace, monospace" fontSize="10">GAIN REDUCTION</text>
            <rect x="214" y="48" width="120" height="14" rx="7" fill="rgba(148,163,184,0.16)" />
            <rect className="layer-new" x={334 - grPx} y="48" width={grPx} height="14" rx="7" fill="var(--warning)" />
            <text x="214" y="92" fill="var(--text-secondary)" fontFamily="ui-monospace, monospace" fontSize="10">ORIG VS MASTER</text>
            <rect x="214" y="104" width="120" height="10" rx="5" fill="rgba(148,163,184,0.14)" />
            <rect className="layer-orig" x="214" y="104" width={hasSignal ? Math.min(120, metrics.origPeak * 120) : 0} height="10" rx="5" fill="var(--orig-stroke)" />
            <rect x="214" y="124" width="120" height="10" rx="5" fill="rgba(148,163,184,0.14)" />
            <rect className="layer-new" x="214" y="124" width={hasSignal ? Math.min(120, metrics.peak * 120) : 0} height="10" rx="5" fill="#A78BFA" />
            <text x="214" y="160" fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9.5">
              {hasSignal ? `GR: -${grDb.toFixed(1)} dB` : 'Нет сигнала'}
            </text>
          </svg>
        );
      }

      case 'limiter': {
        const ceilNorm = Math.max(0, Math.min(1, 1 + chain.limiter.ceiling / 12));
        const ceilY = 24 + (1 - ceilNorm) * 148;
        const origH = hasSignal ? Math.min(148, metrics.origPeak * 148) : 0;
        const newH = hasSignal ? Math.min(148, metrics.peak * 148) : 0;
        const limGr = Math.abs(metrics.limiterGrDb);
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <line x1="30" y1={ceilY} x2="330" y2={ceilY} stroke="var(--danger)" strokeWidth="1.6" strokeDasharray="5 3" />
            <text x="218" y={Math.max(16, ceilY - 6)} fill="var(--danger)" fontFamily="ui-monospace, monospace" fontSize="9.5" fontWeight="700">
              CEILING {chain.limiter.ceiling.toFixed(1)} dBFS
            </text>
            <g fill="rgba(148,163,184,0.14)">
              <rect x="65" y="24" width="32" height="148" rx="6" />
              <rect x="115" y="24" width="32" height="148" rx="6" />
              <rect x="200" y="24" width="32" height="148" rx="6" />
              <rect x="250" y="24" width="32" height="148" rx="6" />
            </g>
            <g className="layer-orig" fill="var(--orig-stroke)">
              <rect x="65" y={172 - origH} width="32" height={origH} rx="6" />
              <rect x="115" y={172 - origH * 0.96} width="32" height={origH * 0.96} rx="6" />
            </g>
            <g className="layer-new" opacity={isToolActive ? 1 : 0.35}>
              <rect x="200" y={172 - newH} width="32" height={newH} rx="6" fill="#FB7185" />
              <rect x="250" y={172 - newH * 0.97} width="32" height={newH * 0.97} rx="6" fill="#FB7185" />
              <circle cx="315" cy={ceilY} r="6" fill="var(--danger)" opacity={limGr > 0.2 ? 1 : 0.2} />
            </g>
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9.5" textAnchor="middle">
              <text x="81" y="188">ORIG L</text>
              <text x="131" y="188">ORIG R</text>
              <text x="216" y="188">NEW L</text>
              <text x="266" y="188">NEW R</text>
            </g>
          </svg>
        );
      }

      case 'stereo': {
        const wFactor = isToolActive ? chain.stereo.width / 100 : 1;
        const rx = hasSignal ? Math.min(60, (14 + metrics.rms * 36) * wFactor) : 14;
        const ry = hasSignal ? Math.min(58, 24 + metrics.peak * 34) : 20;
        const corrX = 180 + metrics.correlation * 110 - 5;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <g stroke="var(--grid-line)" strokeWidth="1" fill="none">
              <circle cx="180" cy="86" r="60" />
              <line x1="180" y1="20" x2="180" y2="152" />
              <line x1="110" y1="86" x2="250" y2="86" />
              <line x1="136" y1="42" x2="224" y2="130" strokeDasharray="3 3" />
              <line x1="224" y1="42" x2="136" y2="130" strokeDasharray="3 3" />
            </g>
            <ellipse className="layer-orig" cx="180" cy="86" rx={hasSignal ? 16 + metrics.origRms * 22 : 12} ry={hasSignal ? 24 + metrics.origPeak * 28 : 18} fill="var(--orig-fill)" stroke="var(--orig-stroke)" strokeWidth="1.5" strokeDasharray="4 3" />
            <ellipse className="layer-new" cx="180" cy="86" rx={rx} ry={ry} fill="rgba(52,211,153,0.16)" stroke="#34D399" strokeWidth="2" opacity={isToolActive ? 1 : 0.35} />
            <rect x="60" y="166" width="240" height="8" rx="4" fill="rgba(148,163,184,0.18)" />
            <line x1="180" y1="162" x2="180" y2="178" stroke="var(--text-muted)" strokeWidth="1.2" />
            <rect x={corrX} y="163" width="10" height="14" rx="4" fill="#34D399" />
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9">
              <text x="42" y="173">-1</text>
              <text x="177" y="190">0</text>
              <text x="306" y="173">+1</text>
            </g>
          </svg>
        );
      }

      case 'sat': {
        const bend = isToolActive ? (chain.sat.drive / 100) * 42 : 0;
        const level = hasSignal ? metrics.rms : 0;
        const dotX = 180 + level * 95;
        const dotY = 100 - Math.tanh(level * (1 + chain.sat.drive / 50)) * 58;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <g stroke="var(--grid-line)" strokeWidth="1">
              <line x1="40" y1="100" x2="320" y2="100" />
              <line x1="180" y1="20" x2="180" y2="180" />
              <rect x="40" y="20" width="280" height="160" rx="8" fill="none" />
            </g>
            <line className="layer-orig" x1="60" y1="168" x2="300" y2="32" stroke="var(--orig-stroke)" strokeWidth="2" strokeDasharray="5 4" />
            <g className="layer-new" opacity={isToolActive ? 1 : 0.35}>
              <path d={`M60 166 C${130 - bend * 0.3} ${166 - bend * 0.2}, 155 100, 180 100 C205 100, ${230 + bend * 0.3} ${34 + bend * 0.2}, 300 34`} fill="none" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
              {hasSignal && <circle cx={dotX} cy={dotY} r="5.5" fill="#F59E0B" stroke="#fff" strokeWidth="1.5" />}
            </g>
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9">
              <text x="48" y="34">OUT +1</text>
              <text x="275" y="172">IN +1</text>
            </g>
          </svg>
        );
      }

      case 'exciter': {
        const bars = 20;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <g stroke="var(--grid-line)" strokeWidth="1">
              <line x1="20" y1="60" x2="340" y2="60" />
              <line x1="20" y1="110" x2="340" y2="110" />
              <line x1="20" y1="160" x2="340" y2="160" />
            </g>
            {Array.from({ length: bars }).map((_, i) => {
              const x = 24 + i * 16;
              const origVal = hasSignal ? (metrics.origSpectrum[12 + Math.floor((i / bars) * 20)] ?? metrics.origHigh) : 0;
              const newVal = hasSignal ? (metrics.newSpectrum[12 + Math.floor((i / bars) * 20)] ?? metrics.high) : 0;
              const origH = Math.max(4, origVal * 110);
              const newH = Math.max(4, newVal * 120);
              return (
                <g key={i}>
                  <rect className="layer-orig" x={x} y={160 - origH} width="5" height={origH} rx="2" fill="var(--orig-stroke)" opacity="0.65" />
                  <rect className="layer-new" x={x + 6} y={160 - newH} width="5" height={newH} rx="2" fill="#22D3EE" opacity={isToolActive ? 0.95 : 0.3} />
                </g>
              );
            })}
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9">
              <text x="24" y="182">{(chain.exciter.freq / 1000).toFixed(1)}kHz</text>
              <text x="165" y="182">10kHz</text>
              <text x="304" y="182">20kHz</text>
            </g>
          </svg>
        );
      }

      case 'mb': {
        const bands = [
          { label: 'LOW', val: hasSignal ? metrics.low : 0, gain: chain.mb.lowGain },
          { label: 'L-MID', val: hasSignal ? (metrics.low + metrics.mid) * 0.5 : 0, gain: chain.mb.midGain },
          { label: 'H-MID', val: hasSignal ? metrics.mid : 0, gain: chain.mb.midGain },
          { label: 'HIGH', val: hasSignal ? metrics.high : 0, gain: chain.mb.highGain },
        ];
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            {bands.map((b, idx) => {
              const bx = 34 + idx * 78;
              const lv = Math.min(126, b.val * 120);
              const thrY = 24 + (1 - Math.max(0, Math.min(1, (chain.mb.threshold + 40) / 40))) * 110;
              return (
                <g key={b.label}>
                  <rect x={bx} y="24" width="58" height="136" rx="8" fill="rgba(148,163,184,0.12)" />
                  <line x1={bx} y1={thrY} x2={bx + 58} y2={thrY} stroke="var(--warning)" strokeWidth="1.5" strokeDasharray="4 3" />
                  <rect className="layer-new" x={bx + 8} y={160 - lv} width="42" height={lv} rx="4" fill="#818CF8" opacity={isToolActive ? 0.9 : 0.35} />
                  <text x={bx + 29} y="180" fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9.5" textAnchor="middle">{b.label}</text>
                </g>
              );
            })}
          </svg>
        );
      }

      case 'reverb': {
        const tailLen = Math.min(280, (chain.reverb.rt60 / 3.5) * 280);
        const tailH = isToolActive ? 25 + (chain.reverb.mix / 100) * 160 : 12;
        const preX = 48 + (chain.reverb.predelay / 100) * 40;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <line x1="20" y1="158" x2="340" y2="158" stroke="var(--grid-line)" />
            <line className="layer-orig" x1="36" y1="158" x2="36" y2={hasSignal ? 158 - metrics.origPeak * 115 : 68} stroke="var(--orig-stroke)" strokeWidth="3" strokeLinecap="round" />
            <path className="layer-new" fill="rgba(192,132,252,0.22)" stroke="#C084FC" strokeWidth="2.2" opacity={isToolActive ? 1 : 0.3} d={`M${preX} 158 L${preX} ${158 - tailH} Q${preX + tailLen * 0.35} ${158 - tailH * 0.32}, ${Math.min(340, preX + tailLen)} 157 L${Math.min(340, preX + tailLen)} 158 Z`} />
            <g fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9">
              <text x="26" y="176">Dry</text>
              <text x="58" y="176">Pre {chain.reverb.predelay}ms</text>
              <text x="275" y="176">RT60 {chain.reverb.rt60}s</text>
            </g>
          </svg>
        );
      }

      case 'dyneq': {
        const freqNorm = Math.max(0.1, Math.min(0.9, Math.log10(chain.dyneq.freq / 40) / 2.7));
        const cx = 20 + freqNorm * 320;
        const activeCut = isToolActive && hasSignal ? Math.abs(metrics.dynEqGainDb) : 0;
        const cutPx = activeCut * 12;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <g stroke="var(--grid-line)" strokeWidth="1">
              <line x1="20" y1="60" x2="340" y2="60" />
              <line x1="20" y1="100" x2="340" y2="100" strokeDasharray="3 3" />
              <line x1="20" y1="140" x2="340" y2="140" />
            </g>
            <line className="layer-orig" x1="20" y1="100" x2="340" y2="100" stroke="var(--orig-stroke)" strokeWidth="2" strokeDasharray="5 4" />
            <g className="layer-new" opacity={isToolActive ? 1 : 0.35}>
              <path d={`M20 100 L${Math.max(30, cx - 50)} 100 Q${cx} ${100 + cutPx}, ${Math.min(330, cx + 50)} 100 L340 100`} fill="none" stroke="#F472B6" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx={cx} cy={100 + cutPx * 0.5} r="5" fill="var(--bg-surface)" stroke="#F472B6" strokeWidth="2" />
            </g>
            <text x={Math.max(24, Math.min(250, cx - 35))} y="178" fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="9.5">
              {hasSignal ? `${chain.dyneq.freq}Hz (Gain: ${metrics.dynEqGainDb.toFixed(1)} dB)` : `${chain.dyneq.freq}Hz · Нет сигнала`}
            </text>
          </svg>
        );
      }

      case 'lufs': {
        const toBarW = (lufs: number) => {
          if (!hasSignal) return 0;
          const norm = Math.max(0, Math.min(1, (lufs + 45) / 42));
          return norm * 238;
        };
        const targetX = 92 + Math.max(0, Math.min(1, (chain.lufs.targetLufs + 45) / 42)) * 238;
        return (
          <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg">
            <line x1={targetX} y1="22" x2={targetX} y2="152" stroke="var(--success)" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x={Math.min(258, targetX - 30)} y="16" fill="var(--success)" fontFamily="ui-monospace, monospace" fontSize="8.5">
              Target ~{chain.lufs.targetLufs} LUFS
            </text>
            <g fill="var(--text-secondary)" fontFamily="ui-monospace, monospace" fontSize="9.5">
              <text x="16" y="48">~Momentary</text>
              <text x="16" y="92">~Short-Term</text>
              <text x="16" y="136">~Integrated</text>
            </g>
            <g fill="rgba(148,163,184,0.14)">
              <rect x="92" y="34" width="238" height="20" rx="5" />
              <rect x="92" y="78" width="238" height="20" rx="5" />
              <rect x="92" y="122" width="238" height="20" rx="5" />
            </g>
            <g className="layer-new">
              <rect x="92" y="34" width={toBarW(metrics.lufsMomentary)} height="20" rx="5" fill="#A3E635" />
              <rect x="92" y="78" width={toBarW(metrics.lufsShortTerm)} height="20" rx="5" fill="#38BDF8" />
              <rect x="92" y="122" width={toBarW(metrics.lufsIntegrated)} height="20" rx="5" fill="#818CF8" />
            </g>
            <text x="16" y="175" fill="var(--text-muted)" fontFamily="ui-monospace, monospace" fontSize="8.8">
              {hasSignal
                ? `Sample Peak: ${metrics.truePeakDb} dBFS (прибл. RMS-оценка)`
                : 'Нет сигнала (прибл. RMS-оценка)'}
            </text>
          </svg>
        );
      }
    }
  };

  return <div className={wrapClass}>{renderSvg()}</div>;
};
