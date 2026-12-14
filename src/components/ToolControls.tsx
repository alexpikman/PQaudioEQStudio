import React, { useState } from 'react';
import { ChainState, IndividualPreset, TOOL_META, ToolId } from '../data/presets';
import { Check, Plus, Trash2, Power, ShieldAlert } from 'lucide-react';

interface ToolControlsProps {
  toolId: ToolId;
  chain: ChainState;
  onChangeChain: (next: ChainState) => void;
  individualPresets: IndividualPreset[];
  onApplyPreset: (preset: IndividualPreset) => void;
  onSavePreset: (toolId: ToolId, name: string) => void;
  onRenamePreset: (presetId: string, newName: string) => void;
  onDeletePreset: (presetId: string) => void;
}

export const ToolControls: React.FC<ToolControlsProps> = ({
  toolId,
  chain,
  onChangeChain,
  individualPresets,
  onApplyPreset,
  onSavePreset,
  onRenamePreset,
  onDeletePreset,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const meta = TOOL_META[toolId];
  const toolPresets = individualPresets.filter((p) => p.toolId === toolId);

  const toggleActive = () => {
    if (toolId === 'lufs') return;
    const current = chain[toolId];
    onChangeChain({ ...chain, [toolId]: { ...current, active: !current.active } });
  };

  const toggleBypass = () => {
    if (toolId === 'lufs') return;
    const current = chain[toolId];
    onChangeChain({ ...chain, [toolId]: { ...current, bypass: !current.bypass } });
  };

  const isActive = toolId === 'lufs' ? true : (chain[toolId] as { active: boolean }).active;
  const isBypass = toolId === 'lufs' ? false : (chain[toolId] as { bypass: boolean }).bypass;

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    unit: string,
    onChange: (val: number) => void
  ) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono font-bold" style={{ color: meta.color }}>
          {value > 0 && unit === 'dB' ? `+${value}` : value} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 rounded-lg cursor-pointer"
        style={{ accentColor: meta.color }}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header Status & ON/OFF / Bypass */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <span
            className="px-2 py-0.5 rounded-md font-mono text-xs font-bold"
            style={{ background: `${meta.color}22`, color: meta.color }}
          >
            {meta.num}
          </span>
          <div>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{meta.title}</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{meta.subtitle}</p>
          </div>
        </div>

        {meta.hasBypass && (
          <div className="flex items-center gap-2">
            <button
              onClick={toggleActive}
              className="btn"
              style={{
                borderColor: isActive ? 'var(--success)' : 'var(--border)',
                color: isActive ? 'var(--success)' : 'var(--text-secondary)',
              }}
            >
              <Power size={13} />
              <span>{isActive ? 'ON' : 'OFF'}</span>
            </button>
            <button
              onClick={toggleBypass}
              className="btn"
              style={{
                borderColor: isBypass ? 'var(--warning)' : 'var(--border)',
                color: isBypass ? 'var(--warning)' : 'var(--text-secondary)',
              }}
            >
              <ShieldAlert size={13} />
              <span>{isBypass ? 'BYPASSED' : 'Bypass'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Tool-specific parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {toolId === 'eq' && (
          <>
            {sliderRow('Sub (80 Hz)', chain.eq.sub, -12, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, eq: { ...chain.eq, sub: v } })
            )}
            {sliderRow('Low (250 Hz)', chain.eq.low, -12, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, eq: { ...chain.eq, low: v } })
            )}
            {sliderRow('Mid (1.2 kHz)', chain.eq.mid, -12, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, eq: { ...chain.eq, mid: v } })
            )}
            {sliderRow('High (5 kHz)', chain.eq.high, -12, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, eq: { ...chain.eq, high: v } })
            )}
            {sliderRow('Air (12 kHz)', chain.eq.air, -12, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, eq: { ...chain.eq, air: v } })
            )}
          </>
        )}

        {toolId === 'comp' && (
          <>
            {sliderRow('Threshold', chain.comp.threshold, -40, 0, 1, 'dB', (v) =>
              onChangeChain({ ...chain, comp: { ...chain.comp, threshold: v } })
            )}
            {sliderRow('Ratio', chain.comp.ratio, 1, 12, 0.5, ':1', (v) =>
              onChangeChain({ ...chain, comp: { ...chain.comp, ratio: v } })
            )}
            {sliderRow('Attack', chain.comp.attack, 1, 100, 1, 'ms', (v) =>
              onChangeChain({ ...chain, comp: { ...chain.comp, attack: v } })
            )}
            {sliderRow('Release', chain.comp.release, 20, 500, 10, 'ms', (v) =>
              onChangeChain({ ...chain, comp: { ...chain.comp, release: v } })
            )}
            {sliderRow('Makeup Gain', chain.comp.makeup, -6, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, comp: { ...chain.comp, makeup: v } })
            )}
          </>
        )}

        {toolId === 'limiter' && (
          <>
            {sliderRow('Ceiling (Sample)', chain.limiter.ceiling, -6, -0.1, 0.1, 'dBFS', (v) =>
              onChangeChain({ ...chain, limiter: { ...chain.limiter, ceiling: v } })
            )}
            {sliderRow('Input Drive / Gain', chain.limiter.gain, 0, 12, 0.5, 'dB', (v) =>
              onChangeChain({ ...chain, limiter: { ...chain.limiter, gain: v } })
            )}
          </>
        )}

        {toolId === 'stereo' && (
          <>
            {sliderRow('Stereo Width', chain.stereo.width, 0, 200, 1, '%', (v) =>
              onChangeChain({ ...chain, stereo: { ...chain.stereo, width: v } })
            )}
          </>
        )}

        {toolId === 'sat' && (
          <>
            {sliderRow('Drive', chain.sat.drive, 0, 100, 1, '%', (v) =>
              onChangeChain({ ...chain, sat: { ...chain.sat, drive: v } })
            )}
            {sliderRow('Mix Blend', chain.sat.mix, 0, 100, 1, '%', (v) =>
              onChangeChain({ ...chain, sat: { ...chain.sat, mix: v } })
            )}
          </>
        )}

        {toolId === 'exciter' && (
          <>
            {sliderRow('Cutoff Frequency', chain.exciter.freq, 2000, 12000, 100, 'Hz', (v) =>
              onChangeChain({ ...chain, exciter: { ...chain.exciter, freq: v } })
            )}
            {sliderRow('Harmonic Amount', chain.exciter.amount, 0, 6, 0.1, 'dB', (v) =>
              onChangeChain({ ...chain, exciter: { ...chain.exciter, amount: v } })
            )}
          </>
        )}

        {toolId === 'mb' && (
          <>
            {sliderRow('Low Band Gain', chain.mb.lowGain, -6, 6, 0.2, 'dB', (v) =>
              onChangeChain({ ...chain, mb: { ...chain.mb, lowGain: v } })
            )}
            {sliderRow('Mid Band Gain', chain.mb.midGain, -6, 6, 0.2, 'dB', (v) =>
              onChangeChain({ ...chain, mb: { ...chain.mb, midGain: v } })
            )}
            {sliderRow('High Band Gain', chain.mb.highGain, -6, 6, 0.2, 'dB', (v) =>
              onChangeChain({ ...chain, mb: { ...chain.mb, highGain: v } })
            )}
            {sliderRow('Multiband Threshold', chain.mb.threshold, -35, -5, 1, 'dB', (v) =>
              onChangeChain({ ...chain, mb: { ...chain.mb, threshold: v } })
            )}
          </>
        )}

        {toolId === 'reverb' && (
          <>
            {sliderRow('Wet Mix', chain.reverb.mix, 0, 50, 1, '%', (v) =>
              onChangeChain({ ...chain, reverb: { ...chain.reverb, mix: v } })
            )}
            {sliderRow('Decay (RT60)', chain.reverb.rt60, 0.3, 3.5, 0.1, 's', (v) =>
              onChangeChain({ ...chain, reverb: { ...chain.reverb, rt60: v } })
            )}
            {sliderRow('Pre-Delay', chain.reverb.predelay, 0, 100, 2, 'ms', (v) =>
              onChangeChain({ ...chain, reverb: { ...chain.reverb, predelay: v } })
            )}
          </>
        )}

        {toolId === 'dyneq' && (
          <>
            {sliderRow('Center Frequency', chain.dyneq.freq, 80, 10000, 20, 'Hz', (v) =>
              onChangeChain({ ...chain, dyneq: { ...chain.dyneq, freq: v } })
            )}
            {sliderRow('Dynamic Cut', chain.dyneq.cut, -8, 0, 0.2, 'dB', (v) =>
              onChangeChain({ ...chain, dyneq: { ...chain.dyneq, cut: v } })
            )}
            {sliderRow('Threshold', chain.dyneq.threshold, -36, -6, 1, 'dB', (v) =>
              onChangeChain({ ...chain, dyneq: { ...chain.dyneq, threshold: v } })
            )}
          </>
        )}

        {toolId === 'lufs' && (
          <>
            {sliderRow('Target Loudness (~)', chain.lufs.targetLufs, -24, -6, 0.5, '~LUFS', (v) =>
              onChangeChain({ ...chain, lufs: { ...chain.lufs, targetLufs: v } })
            )}
          </>
        )}
      </div>

      {/* Individual Presets Library for this tool */}
      <div className="pt-3 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            Пресеты модуля ({toolPresets.length})
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Новый пресет..."
              className="px-2.5 py-1 text-xs rounded-lg outline-none"
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
                width: '140px',
              }}
            />
            <button
              onClick={() => {
                if (!newPresetName.trim()) return;
                onSavePreset(toolId, newPresetName.trim());
                setNewPresetName('');
              }}
              className="btn btn-primary"
              title="Сохранить индивидуальный пресет"
            >
              <Plus size={12} />
              <span>Сохранить</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
          {toolPresets.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              {editingId === p.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editingName.trim()) onRenamePreset(p.id, editingName.trim());
                    setEditingId(null);
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className="w-24 px-1 text-[11px] rounded outline-none"
                    style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--accent)' }}
                    autoFocus
                  />
                  <button type="submit" className="text-emerald-500">
                    <Check size={11} />
                  </button>
                </form>
              ) : (
                <>
                  <button
                    onClick={() => onApplyPreset(p)}
                    className="font-medium hover:underline text-left"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {p.name}
                  </button>
                  {p.isCustom && (
                    <>
                      <button
                        onClick={() => {
                          setEditingId(p.id);
                          setEditingName(p.name);
                        }}
                        className="opacity-60 hover:opacity-100 ml-1"
                        title="Переименовать"
                      >
                        ✎
                      </button>
                      <button
                        onClick={() => onDeletePreset(p.id)}
                        className="opacity-60 hover:opacity-100 text-rose-500"
                        title="Удалить"
                      >
                        <Trash2 size={10} />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
