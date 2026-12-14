export type ToolId =
  | 'eq'
  | 'comp'
  | 'limiter'
  | 'stereo'
  | 'sat'
  | 'exciter'
  | 'mb'
  | 'reverb'
  | 'dyneq'
  | 'lufs';

export interface ChainState {
  inputGain: number; // dB (-12 to +12)
  eq: { active: boolean; bypass: boolean; sub: number; low: number; mid: number; high: number; air: number };
  comp: { active: boolean; bypass: boolean; threshold: number; ratio: number; attack: number; release: number; makeup: number };
  limiter: { active: boolean; bypass: boolean; ceiling: number; gain: number };
  stereo: { active: boolean; bypass: boolean; width: number }; // 0 to 200%
  sat: { active: boolean; bypass: boolean; drive: number; mix: number };
  exciter: { active: boolean; bypass: boolean; freq: number; amount: number };
  mb: { active: boolean; bypass: boolean; lowGain: number; midGain: number; highGain: number; threshold: number };
  reverb: { active: boolean; bypass: boolean; mix: number; rt60: number; predelay: number };
  dyneq: { active: boolean; bypass: boolean; threshold: number; cut: number; freq: number };
  lufs: { active: boolean; targetLufs: number };
}

export interface IndividualPreset {
  id: string;
  toolId: ToolId;
  name: string;
  isCustom?: boolean;
  params: Record<string, any>;
}

export interface ComplexPreset {
  id: string;
  name: string;
  description: string;
  isCustom?: boolean;
  order: ToolId[];
  chain: ChainState;
}

export const DEFAULT_TOOL_ORDER: ToolId[] = [
  'eq',
  'dyneq',
  'comp',
  'mb',
  'sat',
  'exciter',
  'stereo',
  'reverb',
  'limiter',
  'lufs',
];

export const TOOL_META: Record<ToolId, { num: string; title: string; subtitle: string; color: string; hasBypass: boolean }> = {
  eq: { num: '01', title: 'Equalizer (EQ)', subtitle: '5-Band Parametric', color: '#38BDF8', hasBypass: true },
  comp: { num: '02', title: 'Compressor', subtitle: 'Dynamics & GR', color: '#A78BFA', hasBypass: true },
  limiter: { num: '03', title: 'Limiter', subtitle: 'Peak Ceiling', color: '#FB7185', hasBypass: true },
  stereo: { num: '04', title: 'Stereo Imager', subtitle: 'Phase & Width', color: '#34D399', hasBypass: true },
  sat: { num: '05', title: 'Saturation', subtitle: 'Harmonic Warmth', color: '#F59E0B', hasBypass: true },
  exciter: { num: '06', title: 'Exciter', subtitle: 'High-Band Air', color: '#22D3EE', hasBypass: true },
  mb: { num: '07', title: 'Multiband Comp', subtitle: '3/4-Band Dynamics', color: '#818CF8', hasBypass: true },
  reverb: { num: '08', title: 'Reverb', subtitle: 'Space & RT60', color: '#C084FC', hasBypass: true },
  dyneq: { num: '09', title: 'Dynamic EQ', subtitle: 'Resonance Taming', color: '#F472B6', hasBypass: true },
  lufs: { num: '10', title: 'Loudness Meter', subtitle: '~LUFS (RMS) / Sample Peak', color: '#A3E635', hasBypass: false },
};

export const INITIAL_CHAIN: ChainState = {
  inputGain: 0,
  eq: { active: true, bypass: false, sub: 1.5, low: 0.5, mid: -0.5, high: 1.5, air: 2.0 },
  comp: { active: true, bypass: false, threshold: -16, ratio: 2.5, attack: 12, release: 120, makeup: 1.0 },
  limiter: { active: true, bypass: false, ceiling: -1.0, gain: 2.0 },
  stereo: { active: true, bypass: false, width: 115 },
  sat: { active: true, bypass: false, drive: 20, mix: 15 },
  exciter: { active: true, bypass: false, freq: 4500, amount: 2.0 },
  mb: { active: true, bypass: false, lowGain: 1.0, midGain: 0.0, highGain: 1.2, threshold: -18 },
  reverb: { active: false, bypass: false, mix: 10, rt60: 1.4, predelay: 20 },
  dyneq: { active: true, bypass: false, threshold: -20, cut: -1.5, freq: 300 },
  lufs: { active: true, targetLufs: -14 },
};

// 10 starter complex presets from spec
export const STARTER_COMPLEX_PRESETS: ComplexPreset[] = [
  {
    id: 'clean-streaming',
    name: 'Clean Streaming',
    description: 'Сбалансированный стандарт -14 LUFS для Spotify, Apple Music и YouTube.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 0.8, low: 0.2, mid: -0.3, high: 1.2, air: 1.8 },
      comp: { active: true, bypass: false, threshold: -16, ratio: 2.2, attack: 15, release: 120, makeup: 1.0 },
      limiter: { active: true, bypass: false, ceiling: -1.0, gain: 1.5 },
      stereo: { active: true, bypass: false, width: 108 },
      sat: { active: true, bypass: false, drive: 12, mix: 10 },
      exciter: { active: true, bypass: false, freq: 5500, amount: 1.2 },
      mb: { active: true, bypass: false, lowGain: 0.5, midGain: 0, highGain: 0.8, threshold: -18 },
      reverb: { active: false, bypass: false, mix: 6, rt60: 1.1, predelay: 24 },
      dyneq: { active: true, bypass: false, threshold: -22, cut: -1.2, freq: 280 },
      lufs: { active: true, targetLufs: -14 },
    },
  },
  {
    id: 'afro-house',
    name: 'Afro House',
    description: 'Плотный саб-грув, тёплая перкуссия и широкое пространство.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 2.5, low: 1.2, mid: -0.6, high: 1.4, air: 2.2 },
      comp: { active: true, bypass: false, threshold: -15, ratio: 3.0, attack: 14, release: 100, makeup: 1.5 },
      limiter: { active: true, bypass: false, ceiling: -0.5, gain: 3.0 },
      stereo: { active: true, bypass: false, width: 124 },
      sat: { active: true, bypass: false, drive: 30, mix: 22 },
      exciter: { active: true, bypass: false, freq: 4800, amount: 2.4 },
      mb: { active: true, bypass: false, lowGain: 1.8, midGain: 0.2, highGain: 1.4, threshold: -16 },
      reverb: { active: true, bypass: false, mix: 12, rt60: 1.6, predelay: 25 },
      dyneq: { active: true, bypass: false, threshold: -20, cut: -2.0, freq: 320 },
      lufs: { active: true, targetLufs: -9 },
    },
  },
  {
    id: 'melodic-house',
    name: 'Melodic House',
    description: 'Эмоциональная глубина, воздушные верха и чёткий центр.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 2.0, low: 0.5, mid: -0.4, high: 2.0, air: 3.0 },
      comp: { active: true, bypass: false, threshold: -17, ratio: 2.6, attack: 18, release: 130, makeup: 1.5 },
      limiter: { active: true, bypass: false, ceiling: -0.5, gain: 2.5 },
      stereo: { active: true, bypass: false, width: 130 },
      sat: { active: true, bypass: false, drive: 22, mix: 18 },
      exciter: { active: true, bypass: false, freq: 6000, amount: 2.8 },
      mb: { active: true, bypass: false, lowGain: 1.2, midGain: 0.4, highGain: 1.8, threshold: -17 },
      reverb: { active: true, bypass: false, mix: 14, rt60: 2.0, predelay: 30 },
      dyneq: { active: true, bypass: false, threshold: -21, cut: -1.8, freq: 450 },
      lufs: { active: true, targetLufs: -10 },
    },
  },
  {
    id: 'deep-house',
    name: 'Deep House',
    description: 'Мягкий округлый низ, аналоговое тепло и бархатная середина.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 2.8, low: 1.5, mid: 0.2, high: 0.8, air: 1.4 },
      comp: { active: true, bypass: false, threshold: -18, ratio: 2.5, attack: 20, release: 150, makeup: 1.2 },
      limiter: { active: true, bypass: false, ceiling: -0.8, gain: 2.0 },
      stereo: { active: true, bypass: false, width: 118 },
      sat: { active: true, bypass: false, drive: 38, mix: 25 },
      exciter: { active: true, bypass: false, freq: 4500, amount: 1.0 },
      mb: { active: true, bypass: false, lowGain: 1.5, midGain: 0.0, highGain: 0.6, threshold: -18 },
      reverb: { active: true, bypass: false, mix: 10, rt60: 1.5, predelay: 20 },
      dyneq: { active: true, bypass: false, threshold: -20, cut: -1.5, freq: 260 },
      lufs: { active: true, targetLufs: -11 },
    },
  },
  {
    id: 'progressive-house',
    name: 'Progressive House',
    description: 'Широкая панорама, мощный драйв и чистый верх.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 2.2, low: 0.8, mid: -0.8, high: 2.4, air: 2.8 },
      comp: { active: true, bypass: false, threshold: -14, ratio: 3.2, attack: 10, release: 90, makeup: 2.0 },
      limiter: { active: true, bypass: false, ceiling: -0.3, gain: 3.5 },
      stereo: { active: true, bypass: false, width: 135 },
      sat: { active: true, bypass: false, drive: 26, mix: 20 },
      exciter: { active: true, bypass: false, freq: 5200, amount: 2.6 },
      mb: { active: true, bypass: false, lowGain: 1.5, midGain: 0.5, highGain: 2.0, threshold: -15 },
      reverb: { active: true, bypass: false, mix: 11, rt60: 1.7, predelay: 22 },
      dyneq: { active: true, bypass: false, threshold: -19, cut: -2.2, freq: 350 },
      lufs: { active: true, targetLufs: -8.5 },
    },
  },
  {
    id: 'organic-house',
    name: 'Organic House',
    description: 'Естественная динамика, живые инструменты и тёплый воздух.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 1.0, low: 0.6, mid: 0.4, high: 1.2, air: 2.4 },
      comp: { active: true, bypass: false, threshold: -20, ratio: 2.0, attack: 25, release: 180, makeup: 0.8 },
      limiter: { active: true, bypass: false, ceiling: -1.0, gain: 1.5 },
      stereo: { active: true, bypass: false, width: 116 },
      sat: { active: true, bypass: false, drive: 24, mix: 18 },
      exciter: { active: true, bypass: false, freq: 6500, amount: 1.8 },
      mb: { active: false, bypass: false, lowGain: 0.5, midGain: 0.2, highGain: 0.8, threshold: -20 },
      reverb: { active: true, bypass: false, mix: 15, rt60: 2.1, predelay: 28 },
      dyneq: { active: true, bypass: false, threshold: -22, cut: -1.2, freq: 300 },
      lufs: { active: true, targetLufs: -13 },
    },
  },
  {
    id: 'club-master',
    name: 'Club Master',
    description: 'Максимальная клубная громкость, кирпичный лимитер и энергичный бас.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 3.5, low: 1.5, mid: -1.0, high: 2.2, air: 2.5 },
      comp: { active: true, bypass: false, threshold: -13, ratio: 4.0, attack: 8, release: 80, makeup: 2.5 },
      limiter: { active: true, bypass: false, ceiling: -0.2, gain: 4.5 },
      stereo: { active: true, bypass: false, width: 128 },
      sat: { active: true, bypass: false, drive: 35, mix: 25 },
      exciter: { active: true, bypass: false, freq: 4500, amount: 2.5 },
      mb: { active: true, bypass: false, lowGain: 2.2, midGain: 0.5, highGain: 1.8, threshold: -14 },
      reverb: { active: false, bypass: false, mix: 5, rt60: 1.2, predelay: 15 },
      dyneq: { active: true, bypass: false, threshold: -18, cut: -2.5, freq: 290 },
      lufs: { active: true, targetLufs: -7.5 },
    },
  },
  {
    id: 'analog-warm',
    name: 'Analog Warm',
    description: 'Винтажная ленточная сатурация, мягкая компрессия и аналоговый характер.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 1.2, low: 1.4, mid: 0.5, high: -0.4, air: 1.0 },
      comp: { active: true, bypass: false, threshold: -19, ratio: 2.2, attack: 28, release: 220, makeup: 1.0 },
      limiter: { active: true, bypass: false, ceiling: -1.2, gain: 1.5 },
      stereo: { active: true, bypass: false, width: 106 },
      sat: { active: true, bypass: false, drive: 50, mix: 32 },
      exciter: { active: false, bypass: false, freq: 5000, amount: 0.8 },
      mb: { active: false, bypass: false, lowGain: 0.4, midGain: 0, highGain: 0, threshold: -20 },
      reverb: { active: true, bypass: false, mix: 10, rt60: 1.6, predelay: 20 },
      dyneq: { active: false, bypass: false, threshold: -22, cut: -1.0, freq: 300 },
      lufs: { active: true, targetLufs: -12 },
    },
  },
  {
    id: 'modern-punch',
    name: 'Modern Punch',
    description: 'Агрессивная атака барабанов, плотная середина и современный блеск.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 2.0, low: 0.8, mid: 0.6, high: 2.5, air: 3.0 },
      comp: { active: true, bypass: false, threshold: -15, ratio: 3.5, attack: 22, release: 95, makeup: 2.0 },
      limiter: { active: true, bypass: false, ceiling: -0.3, gain: 3.2 },
      stereo: { active: true, bypass: false, width: 120 },
      sat: { active: true, bypass: false, drive: 30, mix: 20 },
      exciter: { active: true, bypass: false, freq: 4200, amount: 2.4 },
      mb: { active: true, bypass: false, lowGain: 1.4, midGain: 0.8, highGain: 1.6, threshold: -16 },
      reverb: { active: false, bypass: false, mix: 6, rt60: 1.1, predelay: 18 },
      dyneq: { active: true, bypass: false, threshold: -19, cut: -1.8, freq: 350 },
      lufs: { active: true, targetLufs: -9 },
    },
  },
  {
    id: 'premium-dynamic',
    name: 'Premium Dynamic',
    description: 'Максимальное сохранение микродинамики и широкого динамического диапазона.',
    order: [...DEFAULT_TOOL_ORDER],
    chain: {
      ...INITIAL_CHAIN,
      eq: { active: true, bypass: false, sub: 0.6, low: 0.3, mid: 0.0, high: 1.0, air: 1.6 },
      comp: { active: true, bypass: false, threshold: -22, ratio: 1.6, attack: 35, release: 240, makeup: 0.5 },
      limiter: { active: true, bypass: false, ceiling: -1.5, gain: 0.8 },
      stereo: { active: true, bypass: false, width: 112 },
      sat: { active: true, bypass: false, drive: 10, mix: 8 },
      exciter: { active: true, bypass: false, freq: 7000, amount: 1.2 },
      mb: { active: false, bypass: false, lowGain: 0, midGain: 0, highGain: 0, threshold: -22 },
      reverb: { active: true, bypass: false, mix: 8, rt60: 1.5, predelay: 24 },
      dyneq: { active: true, bypass: false, threshold: -24, cut: -1.0, freq: 300 },
      lufs: { active: true, targetLufs: -15 },
    },
  },
];

// Generate 10 individual presets for each of the 10 tools
export const STARTER_INDIVIDUAL_PRESETS: IndividualPreset[] = [
  // EQ (10)
  { id: 'eq-1', toolId: 'eq', name: 'Flat Reference', params: { sub: 0, low: 0, mid: 0, high: 0, air: 0 } },
  { id: 'eq-2', toolId: 'eq', name: 'Club Sub Boost', params: { sub: 3.5, low: 1.0, mid: -0.5, high: 1.5, air: 2.0 } },
  { id: 'eq-3', toolId: 'eq', name: 'Vocal Clarity', params: { sub: -1.5, low: -0.5, mid: 1.5, high: 2.5, air: 2.0 } },
  { id: 'eq-4', toolId: 'eq', name: 'Warm Analog Tilt', params: { sub: 1.5, low: 1.2, mid: 0.3, high: -0.8, air: 0.5 } },
  { id: 'eq-5', toolId: 'eq', name: 'Silky Air Top', params: { sub: 0.5, low: 0, mid: -0.4, high: 2.0, air: 4.0 } },
  { id: 'eq-6', toolId: 'eq', name: 'Mud Cut 250Hz', params: { sub: 0.5, low: -2.5, mid: 0.5, high: 1.0, air: 1.5 } },
  { id: 'eq-7', toolId: 'eq', name: 'Broadcast Voice', params: { sub: -4.0, low: -1.0, mid: 2.0, high: 2.2, air: 1.0 } },
  { id: 'eq-8', toolId: 'eq', name: 'Smile Curve', params: { sub: 2.5, low: 1.0, mid: -2.0, high: 2.0, air: 3.0 } },
  { id: 'eq-9', toolId: 'eq', name: 'Acoustic Shine', params: { sub: -0.5, low: 0.5, mid: 0.2, high: 1.8, air: 3.2 } },
  { id: 'eq-10', toolId: 'eq', name: 'Sub Tightener', params: { sub: -2.0, low: 1.5, mid: 0, high: 0.8, air: 1.2 } },
  // Compressor (10)
  { id: 'comp-1', toolId: 'comp', name: 'Gentle Glue', params: { threshold: -18, ratio: 2.0, attack: 25, release: 150, makeup: 1.0 } },
  { id: 'comp-2', toolId: 'comp', name: 'Punchy Bus', params: { threshold: -15, ratio: 4.0, attack: 30, release: 80, makeup: 2.0 } },
  { id: 'comp-3', toolId: 'comp', name: 'Opto Smooth', params: { threshold: -20, ratio: 2.5, attack: 35, release: 220, makeup: 1.5 } },
  { id: 'comp-4', toolId: 'comp', name: 'Aggressive EDM', params: { threshold: -12, ratio: 5.0, attack: 8, release: 60, makeup: 2.5 } },
  { id: 'comp-5', toolId: 'comp', name: 'Transparent Level', params: { threshold: -22, ratio: 1.5, attack: 15, release: 120, makeup: 0.5 } },
  { id: 'comp-6', toolId: 'comp', name: 'Hip-Hop Heavy', params: { threshold: -14, ratio: 4.5, attack: 12, release: 100, makeup: 2.2 } },
  { id: 'comp-7', toolId: 'comp', name: 'Acoustic Control', params: { threshold: -21, ratio: 1.8, attack: 28, release: 180, makeup: 0.8 } },
  { id: 'comp-8', toolId: 'comp', name: 'Vocal Peak Tamer', params: { threshold: -19, ratio: 3.2, attack: 5, release: 90, makeup: 1.5 } },
  { id: 'comp-9', toolId: 'comp', name: 'Transient Smash', params: { threshold: -10, ratio: 6.0, attack: 3, release: 50, makeup: 3.0 } },
  { id: 'comp-10', toolId: 'comp', name: 'Mastering Standard', params: { threshold: -16, ratio: 2.5, attack: 15, release: 120, makeup: 1.2 } },
  // Limiter (10)
  { id: 'lim-1', toolId: 'limiter', name: 'Spotify -1.0 dBTP', params: { ceiling: -1.0, gain: 2.0 } },
  { id: 'lim-2', toolId: 'limiter', name: 'Club Loud -0.2 dB', params: { ceiling: -0.2, gain: 4.5 } },
  { id: 'lim-3', toolId: 'limiter', name: 'Apple Digital -1.0', params: { ceiling: -1.0, gain: 1.5 } },
  { id: 'lim-4', toolId: 'limiter', name: 'Vinyl Safe -1.5 dB', params: { ceiling: -1.5, gain: 1.0 } },
  { id: 'lim-5', toolId: 'limiter', name: 'YouTube -1.0 dB', params: { ceiling: -1.0, gain: 2.2 } },
  { id: 'lim-6', toolId: 'limiter', name: 'Max Brickwall', params: { ceiling: -0.1, gain: 5.5 } },
  { id: 'lim-7', toolId: 'limiter', name: 'Dynamic Jazz -2.0', params: { ceiling: -2.0, gain: 0.5 } },
  { id: 'lim-8', toolId: 'limiter', name: 'Broadcast -1.0', params: { ceiling: -1.0, gain: 1.8 } },
  { id: 'lim-9', toolId: 'limiter', name: 'EDM Festival -0.3', params: { ceiling: -0.3, gain: 4.0 } },
  { id: 'lim-10', toolId: 'limiter', name: 'Clean Safety -0.5', params: { ceiling: -0.5, gain: 1.2 } },
  // Stereo Imager (10)
  { id: 'st-1', toolId: 'stereo', name: 'Natural 100%', params: { width: 100 } },
  { id: 'st-2', toolId: 'stereo', name: 'Subtle Width 112%', params: { width: 112 } },
  { id: 'st-3', toolId: 'stereo', name: 'Wide Pop 125%', params: { width: 125 } },
  { id: 'st-4', toolId: 'stereo', name: 'Ultra Club 140%', params: { width: 140 } },
  { id: 'st-5', toolId: 'stereo', name: 'Mono Check 0%', params: { width: 0 } },
  { id: 'st-6', toolId: 'stereo', name: 'Tight Focus 85%', params: { width: 85 } },
  { id: 'st-7', toolId: 'stereo', name: 'Ambient Space 155%', params: { width: 155 } },
  { id: 'st-8', toolId: 'stereo', name: 'Balanced EDM 130%', params: { width: 130 } },
  { id: 'st-9', toolId: 'stereo', name: 'Acoustic Stage 118%', params: { width: 118 } },
  { id: 'st-10', toolId: 'stereo', name: 'Vinyl Narrow 92%', params: { width: 92 } },
  // Saturation (10)
  { id: 'sat-1', toolId: 'sat', name: 'Clean Bypass 0%', params: { drive: 0, mix: 0 } },
  { id: 'sat-2', toolId: 'sat', name: 'Subtle Tape', params: { drive: 15, mix: 12 } },
  { id: 'sat-3', toolId: 'sat', name: 'Warm Tube', params: { drive: 28, mix: 20 } },
  { id: 'sat-4', toolId: 'sat', name: 'Console Drive', params: { drive: 35, mix: 25 } },
  { id: 'sat-5', toolId: 'sat', name: 'Thick Bass Grit', params: { drive: 48, mix: 30 } },
  { id: 'sat-6', toolId: 'sat', name: 'Vintage Reel', params: { drive: 42, mix: 28 } },
  { id: 'sat-7', toolId: 'sat', name: 'Soft Clip Glow', params: { drive: 22, mix: 15 } },
  { id: 'sat-8', toolId: 'sat', name: 'Heavy Transformer', params: { drive: 60, mix: 35 } },
  { id: 'sat-9', toolId: 'sat', name: 'Lo-Fi Color', params: { drive: 75, mix: 45 } },
  { id: 'sat-10', toolId: 'sat', name: 'Mastering Sheen', params: { drive: 18, mix: 10 } },
  // Exciter (10)
  { id: 'exc-1', toolId: 'exciter', name: 'Gentle Air 6kHz', params: { freq: 6000, amount: 1.5 } },
  { id: 'exc-2', toolId: 'exciter', name: 'Vocal Presence 4.5k', params: { freq: 4500, amount: 2.4 } },
  { id: 'exc-3', toolId: 'exciter', name: 'Silky 10kHz Sheen', params: { freq: 10000, amount: 3.0 } },
  { id: 'exc-4', toolId: 'exciter', name: 'EDM Crisp 5kHz', params: { freq: 5000, amount: 3.2 } },
  { id: 'exc-5', toolId: 'exciter', name: 'Subtle Sparkle', params: { freq: 8000, amount: 1.2 } },
  { id: 'exc-6', toolId: 'exciter', name: 'Aggressive Bite 3.5k', params: { freq: 3500, amount: 2.8 } },
  { id: 'exc-7', toolId: 'exciter', name: 'Acoustic Brilliance', params: { freq: 7500, amount: 2.2 } },
  { id: 'exc-8', toolId: 'exciter', name: 'Hi-Hat Sizzle 9k', params: { freq: 9000, amount: 2.6 } },
  { id: 'exc-9', toolId: 'exciter', name: 'Radio Bright', params: { freq: 5500, amount: 3.5 } },
  { id: 'exc-10', toolId: 'exciter', name: 'Transparent Top', params: { freq: 12000, amount: 1.8 } },
  // Multiband (10)
  { id: 'mb-1', toolId: 'mb', name: 'Balanced 3-Band', params: { lowGain: 0.5, midGain: 0, highGain: 0.8, threshold: -18 } },
  { id: 'mb-2', toolId: 'mb', name: 'Tight Low End', params: { lowGain: 1.8, midGain: -0.3, highGain: 1.0, threshold: -16 } },
  { id: 'mb-3', toolId: 'mb', name: 'Pop Polish', params: { lowGain: 1.0, midGain: 0.4, highGain: 1.8, threshold: -17 } },
  { id: 'mb-4', toolId: 'mb', name: 'Club Power', params: { lowGain: 2.4, midGain: 0.6, highGain: 2.0, threshold: -14 } },
  { id: 'mb-5', toolId: 'mb', name: 'De-Boxy Mids', params: { lowGain: 0.8, midGain: -1.5, highGain: 1.2, threshold: -19 } },
  { id: 'mb-6', toolId: 'mb', name: 'Smooth Highs', params: { lowGain: 1.0, midGain: 0.2, highGain: -0.6, threshold: -18 } },
  { id: 'mb-7', toolId: 'mb', name: 'Broadcast Control', params: { lowGain: -1.0, midGain: 1.5, highGain: 1.0, threshold: -20 } },
  { id: 'mb-8', toolId: 'mb', name: 'Deep Groove', params: { lowGain: 2.2, midGain: 0, highGain: 0.5, threshold: -17 } },
  { id: 'mb-9', toolId: 'mb', name: 'Airy Acoustic', params: { lowGain: 0, midGain: 0.4, highGain: 1.6, threshold: -21 } },
  { id: 'mb-10', toolId: 'mb', name: 'Heavy Trap', params: { lowGain: 3.0, midGain: -0.5, highGain: 1.5, threshold: -15 } },
  // Reverb (10)
  { id: 'rev-1', toolId: 'reverb', name: 'Mastering Room', params: { mix: 8, rt60: 0.9, predelay: 18 } },
  { id: 'rev-2', toolId: 'reverb', name: 'Warm Studio', params: { mix: 12, rt60: 1.3, predelay: 22 } },
  { id: 'rev-3', toolId: 'reverb', name: 'Melodic Hall', params: { mix: 16, rt60: 2.2, predelay: 30 } },
  { id: 'rev-4', toolId: 'reverb', name: 'Subtle Air', params: { mix: 6, rt60: 1.1, predelay: 25 } },
  { id: 'rev-5', toolId: 'reverb', name: 'Deep Plate', params: { mix: 14, rt60: 1.8, predelay: 15 } },
  { id: 'rev-6', toolId: 'reverb', name: 'Organic Space', params: { mix: 15, rt60: 2.0, predelay: 28 } },
  { id: 'rev-7', toolId: 'reverb', name: 'Tight Ambience', params: { mix: 10, rt60: 0.6, predelay: 10 } },
  { id: 'rev-8', toolId: 'reverb', name: 'Lush Cathedral', params: { mix: 22, rt60: 3.2, predelay: 35 } },
  { id: 'rev-9', toolId: 'reverb', name: 'Club Glue', params: { mix: 7, rt60: 1.2, predelay: 20 } },
  { id: 'rev-10', toolId: 'reverb', name: 'Dry Focus', params: { mix: 3, rt60: 0.5, predelay: 12 } },
  // Dynamic EQ (10)
  { id: 'deq-1', toolId: 'dyneq', name: 'Tame 280Hz Boxiness', params: { threshold: -20, cut: -2.0, freq: 280 } },
  { id: 'deq-2', toolId: 'dyneq', name: 'De-Harsh 3.5kHz', params: { threshold: -18, cut: -2.5, freq: 3500 } },
  { id: 'deq-3', toolId: 'dyneq', name: 'Sub Boom Control', params: { threshold: -16, cut: -3.0, freq: 90 } },
  { id: 'deq-4', toolId: 'dyneq', name: 'De-Ess 6.2kHz', params: { threshold: -22, cut: -3.5, freq: 6200 } },
  { id: 'deq-5', toolId: 'dyneq', name: 'Warm Mud Trim 220Hz', params: { threshold: -21, cut: -1.8, freq: 220 } },
  { id: 'deq-6', toolId: 'dyneq', name: 'Nasal Cut 900Hz', params: { threshold: -20, cut: -1.5, freq: 900 } },
  { id: 'deq-7', toolId: 'dyneq', name: 'Presence Guard 2.4k', params: { threshold: -19, cut: -2.0, freq: 2400 } },
  { id: 'deq-8', toolId: 'dyneq', name: 'Subtle Resonance', params: { threshold: -24, cut: -1.0, freq: 400 } },
  { id: 'deq-9', toolId: 'dyneq', name: 'Club Low-Mid Clean', params: { threshold: -17, cut: -2.8, freq: 320 } },
  { id: 'deq-10', toolId: 'dyneq', name: 'Top Smooth 8kHz', params: { threshold: -20, cut: -2.2, freq: 8000 } },
  // Loudness Meter targets (10)
  { id: 'lufs-1', toolId: 'lufs', name: 'Spotify / Streaming (-14)', params: { targetLufs: -14 } },
  { id: 'lufs-2', toolId: 'lufs', name: 'Apple Music (-16)', params: { targetLufs: -16 } },
  { id: 'lufs-3', toolId: 'lufs', name: 'YouTube (-14)', params: { targetLufs: -14 } },
  { id: 'lufs-4', toolId: 'lufs', name: 'Club / DJ (-8)', params: { targetLufs: -8 } },
  { id: 'lufs-5', toolId: 'lufs', name: 'EDM Festival (-7)', params: { targetLufs: -7 } },
  { id: 'lufs-6', toolId: 'lufs', name: 'Deep / Organic (-11)', params: { targetLufs: -11 } },
  { id: 'lufs-7', toolId: 'lufs', name: 'Pop Radio (-9)', params: { targetLufs: -9 } },
  { id: 'lufs-8', toolId: 'lufs', name: 'Broadcast EBU R128 (-23)', params: { targetLufs: -23 } },
  { id: 'lufs-9', toolId: 'lufs', name: 'Podcast (-16)', params: { targetLufs: -16 } },
  { id: 'lufs-10', toolId: 'lufs', name: 'Dynamic Audiophile (-15)', params: { targetLufs: -15 } },
];
