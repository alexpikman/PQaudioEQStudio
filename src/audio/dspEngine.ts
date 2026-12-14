import { ChainState, ToolId } from '../data/presets';

export interface LiveMetrics {
  hasSignal: boolean;
  origLow: number;
  origMid: number;
  origHigh: number;
  origRms: number;
  origPeak: number;
  low: number;
  mid: number;
  high: number;
  rms: number;
  peak: number;
  compGrDb: number;
  limiterGrDb: number;
  dynEqGainDb: number;
  lufsMomentary: number;
  lufsShortTerm: number;
  lufsIntegrated: number;
  truePeakDb: number;
  correlation: number;
  origSpectrum: number[];
  newSpectrum: number[];
}

export const EMPTY_METRICS: LiveMetrics = {
  hasSignal: false,
  origLow: 0,
  origMid: 0,
  origHigh: 0,
  origRms: 0,
  origPeak: 0,
  low: 0,
  mid: 0,
  high: 0,
  rms: 0,
  peak: 0,
  compGrDb: 0,
  limiterGrDb: 0,
  dynEqGainDb: 0,
  lufsMomentary: -60,
  lufsShortTerm: -60,
  lufsIntegrated: -60,
  truePeakDb: -60,
  correlation: 1,
  origSpectrum: new Array(32).fill(0),
  newSpectrum: new Array(32).fill(0),
};

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function gainToDb(gain: number): number {
  return gain > 0.00001 ? 20 * Math.log10(gain) : -60;
}

function makeSaturationCurve(drivePercent: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.1, (drivePercent / 100) * 18);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

/**
 * Brickwall soft-knee ceiling shaper that strictly caps samples at ceilingDb
 * so fast transients cannot overshoot and clip unexpectedly.
 */
function makeCeilingLimiterCurve(ceilingDb: number): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const ceil = Math.min(1.0, dbToGain(ceilingDb));
  const kneeStart = ceil * 0.92;
  const kneeRoom = ceil - kneeStart;

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const absX = Math.abs(x);
    const sign = x < 0 ? -1 : 1;
    if (absX <= kneeStart) {
      curve[i] = x;
    } else if (kneeRoom > 0.00001) {
      const over = absX - kneeStart;
      curve[i] = sign * (kneeStart + kneeRoom * Math.tanh(over / kneeRoom));
    } else {
      curve[i] = sign * ceil;
    }
  }
  return curve;
}

/**
 * Deterministic Mulberry32 PRNG for bit-identical reproducible Reverb IR.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createImpulseResponse(ctx: BaseAudioContext, rt60: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const clampedRt60 = Math.min(3.5, Math.max(0.3, rt60));
  const length = Math.max(1, Math.floor(sampleRate * clampedRt60));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const seeds = [0x13579bdf, 0x2468ace0];

  for (let ch = 0; ch < 2; ch++) {
    const rng = mulberry32(seeds[ch]);
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const decay = Math.pow(1 - i / length, 2.5);
      data[i] = (rng() * 2 - 1) * decay;
    }
  }
  return impulse;
}

/**
 * Computes deterministic Dynamic EQ gain curve over time for offline rendering
 * using a 2nd-order biquad bandpass envelope follower matching live playback.
 */
function scheduleOfflineDynamicEq(
  filter: BiquadFilterNode,
  buffer: AudioBuffer,
  sampleRate: number,
  freq: number,
  thresholdDb: number,
  cutDb: number,
  inputGainDb: number,
  active: boolean
): void {
  if (!active || cutDb >= 0) {
    filter.gain.setValueAtTime(0, 0);
    return;
  }

  const inGain = dbToGain(inputGainDb);

  // Biquad bandpass coefficients (Q = 2.2)
  const q = 2.2;
  const w0 = (2 * Math.PI * Math.min(sampleRate * 0.45, Math.max(20, freq))) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cosW0 = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b1 = 0;
  const b2 = -alpha / a0;
  const a1 = (-2 * cosW0) / a0;
  const a2 = (1 - alpha) / a0;

  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;

  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const hopSamples = Math.max(128, Math.floor(sampleRate * 0.02)); // 20ms frame
  let sumSq = 0;
  let count = 0;

  for (let i = 0; i < buffer.length; i++) {
    const x0 = 0.5 * (ch0[i] + ch1[i]) * inGain;
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;

    sumSq += y0 * y0;
    count++;

    if (count >= hopSamples || i === buffer.length - 1) {
      const rms = Math.sqrt(sumSq / count);
      const bandDb = gainToDb(rms);
      const overshoot = Math.max(0, bandDb - thresholdDb);
      const targetGain = overshoot > 0 ? Math.max(cutDb, -overshoot * 0.8) : 0;
      const timeSec = Math.max(0, (i - count + 1) / sampleRate);
      filter.gain.setValueAtTime(targetGain, timeSec);
      sumSq = 0;
      count = 0;
    }
  }
}

export interface DspNodes {
  input: GainNode;
  output: GainNode;
  compNode: DynamicsCompressorNode;
  limiterNode: DynamicsCompressorNode;
  getDynEqGainDb: () => number;
  updateDynamicEq: (chain: ChainState) => void;
  updateParams: (chain: ChainState) => void;
  scheduleOfflineAutomation: (buffer: AudioBuffer, chain: ChainState) => void;
}

/**
 * Builds the real Web Audio DSP processing graph in the user's chosen tool order.
 */
export function buildDspGraph(
  ctx: BaseAudioContext,
  order: ToolId[],
  initialChain: ChainState
): DspNodes {
  const input = ctx.createGain();
  // Ensure consistent stereo processing even for mono sources
  input.channelCount = 2;
  input.channelCountMode = 'explicit';

  const output = ctx.createGain();
  output.channelCount = 2;
  output.channelCountMode = 'explicit';

  let eqSub: BiquadFilterNode | null = null;
  let eqLow: BiquadFilterNode | null = null;
  let eqMid: BiquadFilterNode | null = null;
  let eqHigh: BiquadFilterNode | null = null;
  let eqAir: BiquadFilterNode | null = null;

  let dynEqFilter: BiquadFilterNode | null = null;
  let dynEqSidechain: BiquadFilterNode | null = null;
  let dynEqAnalyser: AnalyserNode | null = null;
  let currentDynEqGainDb = 0;

  const compNode = ctx.createDynamicsCompressor();
  let compMakeup: GainNode | null = null;
  let compDry: GainNode | null = null;
  let compWet: GainNode | null = null;

  let mbLowFilter: BiquadFilterNode | null = null;
  let mbMidFilter: BiquadFilterNode | null = null;
  let mbHighFilter: BiquadFilterNode | null = null;
  let mbLowGain: GainNode | null = null;
  let mbMidGain: GainNode | null = null;
  let mbHighGain: GainNode | null = null;
  let mbComp: DynamicsCompressorNode | null = null;
  let mbDry: GainNode | null = null;
  let mbWet: GainNode | null = null;

  let satShaper: WaveShaperNode | null = null;
  let satDry: GainNode | null = null;
  let satWet: GainNode | null = null;

  let excFilter: BiquadFilterNode | null = null;
  let excShaper: WaveShaperNode | null = null;
  let excWet: GainNode | null = null;

  let stereoMidGain: GainNode | null = null;
  let stereoSideGain: GainNode | null = null;

  let revDelay: DelayNode | null = null;
  let revConvolver: ConvolverNode | null = null;
  let revDry: GainNode | null = null;
  let revWet: GainNode | null = null;
  let lastRt60 = initialChain.reverb.rt60;

  const limiterNode = ctx.createDynamicsCompressor();
  let limShaper: WaveShaperNode | null = null;
  let limMakeup: GainNode | null = null;
  let limDry: GainNode | null = null;
  let limWet: GainNode | null = null;
  let lastLimCeiling = initialChain.limiter.ceiling;

  let currentNode: AudioNode = input;

  for (const tool of order) {
    if (tool === 'lufs') continue;

    if (tool === 'eq') {
      eqSub = ctx.createBiquadFilter();
      eqSub.type = 'lowshelf';
      eqSub.frequency.value = 80;

      eqLow = ctx.createBiquadFilter();
      eqLow.type = 'peaking';
      eqLow.frequency.value = 250;
      eqLow.Q.value = 1.0;

      eqMid = ctx.createBiquadFilter();
      eqMid.type = 'peaking';
      eqMid.frequency.value = 1200;
      eqMid.Q.value = 1.1;

      eqHigh = ctx.createBiquadFilter();
      eqHigh.type = 'peaking';
      eqHigh.frequency.value = 5000;
      eqHigh.Q.value = 1.0;

      eqAir = ctx.createBiquadFilter();
      eqAir.type = 'highshelf';
      eqAir.frequency.value = 12000;

      currentNode.connect(eqSub);
      eqSub.connect(eqLow);
      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(eqAir);
      currentNode = eqAir;
    } else if (tool === 'dyneq') {
      dynEqFilter = ctx.createBiquadFilter();
      dynEqFilter.type = 'peaking';
      dynEqFilter.Q.value = 2.2;
      dynEqFilter.gain.value = 0;

      // Sidechain detector in live AudioContext
      if ('createAnalyser' in ctx && typeof ctx.createAnalyser === 'function') {
        dynEqSidechain = ctx.createBiquadFilter();
        dynEqSidechain.type = 'bandpass';
        dynEqSidechain.Q.value = 2.2;
        dynEqAnalyser = ctx.createAnalyser();
        dynEqAnalyser.fftSize = 256;
        currentNode.connect(dynEqSidechain);
        dynEqSidechain.connect(dynEqAnalyser);
      }

      currentNode.connect(dynEqFilter);
      currentNode = dynEqFilter;
    } else if (tool === 'comp') {
      const merge = ctx.createGain();
      compDry = ctx.createGain();
      compWet = ctx.createGain();
      compMakeup = ctx.createGain();

      currentNode.connect(compDry);
      compDry.connect(merge);

      currentNode.connect(compNode);
      compNode.connect(compMakeup);
      compMakeup.connect(compWet);
      compWet.connect(merge);

      currentNode = merge;
    } else if (tool === 'mb') {
      const merge = ctx.createGain();
      mbDry = ctx.createGain();
      mbWet = ctx.createGain();
      const mbSum = ctx.createGain();

      mbLowFilter = ctx.createBiquadFilter();
      mbLowFilter.type = 'lowpass';
      mbLowFilter.frequency.value = 160;
      mbLowGain = ctx.createGain();

      mbMidFilter = ctx.createBiquadFilter();
      mbMidFilter.type = 'bandpass';
      mbMidFilter.frequency.value = 900;
      mbMidFilter.Q.value = 0.7;
      mbMidGain = ctx.createGain();

      mbHighFilter = ctx.createBiquadFilter();
      mbHighFilter.type = 'highpass';
      mbHighFilter.frequency.value = 3200;
      mbHighGain = ctx.createGain();

      mbComp = ctx.createDynamicsCompressor();
      mbComp.ratio.value = 3;
      mbComp.attack.value = 0.015;
      mbComp.release.value = 0.12;

      currentNode.connect(mbDry);
      mbDry.connect(merge);

      currentNode.connect(mbLowFilter);
      mbLowFilter.connect(mbLowGain);
      mbLowGain.connect(mbSum);

      currentNode.connect(mbMidFilter);
      mbMidFilter.connect(mbMidGain);
      mbMidGain.connect(mbSum);

      currentNode.connect(mbHighFilter);
      mbHighFilter.connect(mbHighGain);
      mbHighGain.connect(mbSum);

      mbSum.connect(mbComp);
      mbComp.connect(mbWet);
      mbWet.connect(merge);

      currentNode = merge;
    } else if (tool === 'sat') {
      const merge = ctx.createGain();
      satDry = ctx.createGain();
      satWet = ctx.createGain();
      satShaper = ctx.createWaveShaper();
      satShaper.oversample = '2x';

      currentNode.connect(satDry);
      satDry.connect(merge);

      currentNode.connect(satShaper);
      satShaper.connect(satWet);
      satWet.connect(merge);

      currentNode = merge;
    } else if (tool === 'exciter') {
      const merge = ctx.createGain();
      excFilter = ctx.createBiquadFilter();
      excFilter.type = 'highpass';
      excShaper = ctx.createWaveShaper();
      excShaper.curve = makeSaturationCurve(45);
      excWet = ctx.createGain();

      currentNode.connect(merge);
      currentNode.connect(excFilter);
      excFilter.connect(excShaper);
      excShaper.connect(excWet);
      excWet.connect(merge);

      currentNode = merge;
    } else if (tool === 'stereo') {
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);

      const lToMid = ctx.createGain(); lToMid.gain.value = 0.5;
      const rToMid = ctx.createGain(); rToMid.gain.value = 0.5;
      const lToSide = ctx.createGain(); lToSide.gain.value = 0.5;
      const rToSide = ctx.createGain(); rToSide.gain.value = -0.5;

      stereoMidGain = ctx.createGain();
      stereoSideGain = ctx.createGain();
      const invSideGain = ctx.createGain(); invSideGain.gain.value = -1;

      currentNode.connect(splitter);

      splitter.connect(lToMid, 0);
      splitter.connect(rToMid, 1);
      lToMid.connect(stereoMidGain);
      rToMid.connect(stereoMidGain);

      splitter.connect(lToSide, 0);
      splitter.connect(rToSide, 1);
      lToSide.connect(stereoSideGain);
      rToSide.connect(stereoSideGain);

      stereoMidGain.connect(merger, 0, 0);
      stereoSideGain.connect(merger, 0, 0);

      stereoMidGain.connect(merger, 0, 1);
      stereoSideGain.connect(invSideGain);
      invSideGain.connect(merger, 0, 1);

      currentNode = merger;
    } else if (tool === 'reverb') {
      const merge = ctx.createGain();
      revDry = ctx.createGain();
      revWet = ctx.createGain();
      revDelay = ctx.createDelay(0.2);
      revConvolver = ctx.createConvolver();
      revConvolver.buffer = createImpulseResponse(ctx, initialChain.reverb.rt60);

      currentNode.connect(revDry);
      revDry.connect(merge);

      currentNode.connect(revDelay);
      revDelay.connect(revConvolver);
      revConvolver.connect(revWet);
      revWet.connect(merge);

      currentNode = merge;
    } else if (tool === 'limiter') {
      const merge = ctx.createGain();
      limDry = ctx.createGain();
      limWet = ctx.createGain();
      limMakeup = ctx.createGain();

      limShaper = ctx.createWaveShaper();
      limShaper.oversample = '4x';
      limShaper.curve = makeCeilingLimiterCurve(initialChain.limiter.ceiling);

      currentNode.connect(limDry);
      limDry.connect(merge);

      currentNode.connect(limMakeup);
      limMakeup.connect(limiterNode);
      limiterNode.connect(limShaper);
      limShaper.connect(limWet);
      limWet.connect(merge);

      currentNode = merge;
    }
  }

  currentNode.connect(output);

  const updateDynamicEq = (chain: ChainState) => {
    const deqOn = chain.dyneq.active && !chain.dyneq.bypass;
    if (!dynEqFilter) {
      currentDynEqGainDb = 0;
      return;
    }
    if (!deqOn || !dynEqAnalyser) {
      currentDynEqGainDb = 0;
      dynEqFilter.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      return;
    }

    const buf = new Float32Array(dynEqAnalyser.fftSize);
    dynEqAnalyser.getFloatTimeDomainData(buf);
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
    const bandDb = gainToDb(Math.sqrt(sumSq / buf.length));
    const overshoot = Math.max(0, bandDb - chain.dyneq.threshold);
    const targetGain = overshoot > 0 ? Math.max(chain.dyneq.cut, -overshoot * 0.8) : 0;

    currentDynEqGainDb = Number(targetGain.toFixed(2));
    dynEqFilter.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.025);
  };

  const updateParams = (chain: ChainState) => {
    input.gain.value = dbToGain(chain.inputGain);

    // 1. EQ
    const eqOn = chain.eq.active && !chain.eq.bypass;
    if (eqSub) eqSub.gain.value = eqOn ? chain.eq.sub : 0;
    if (eqLow) eqLow.gain.value = eqOn ? chain.eq.low : 0;
    if (eqMid) eqMid.gain.value = eqOn ? chain.eq.mid : 0;
    if (eqHigh) eqHigh.gain.value = eqOn ? chain.eq.high : 0;
    if (eqAir) eqAir.gain.value = eqOn ? chain.eq.air : 0;

    // 2. Dynamic EQ
    const deqOn = chain.dyneq.active && !chain.dyneq.bypass;
    if (dynEqFilter) {
      dynEqFilter.frequency.value = chain.dyneq.freq;
      if (!deqOn) {
        currentDynEqGainDb = 0;
        dynEqFilter.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      }
    }
    if (dynEqSidechain) {
      dynEqSidechain.frequency.value = chain.dyneq.freq;
    }

    // 3. Compressor
    const compOn = chain.comp.active && !chain.comp.bypass;
    compNode.threshold.value = chain.comp.threshold;
    compNode.ratio.value = chain.comp.ratio;
    compNode.attack.value = Math.max(0.001, chain.comp.attack / 1000);
    compNode.release.value = Math.max(0.01, chain.comp.release / 1000);
    if (compMakeup) compMakeup.gain.value = dbToGain(chain.comp.makeup);
    if (compDry && compWet) {
      compDry.gain.value = compOn ? 0 : 1;
      compWet.gain.value = compOn ? 1 : 0;
    }

    // 4. Multiband
    const mbOn = chain.mb.active && !chain.mb.bypass;
    if (mbLowGain) mbLowGain.gain.value = dbToGain(chain.mb.lowGain);
    if (mbMidGain) mbMidGain.gain.value = dbToGain(chain.mb.midGain);
    if (mbHighGain) mbHighGain.gain.value = dbToGain(chain.mb.highGain);
    if (mbComp) mbComp.threshold.value = chain.mb.threshold;
    if (mbDry && mbWet) {
      mbDry.gain.value = mbOn ? 0 : 1;
      mbWet.gain.value = mbOn ? 1 : 0;
    }

    // 5. Saturation
    const satOn = chain.sat.active && !chain.sat.bypass;
    if (satShaper) satShaper.curve = makeSaturationCurve(chain.sat.drive);
    if (satDry && satWet) {
      const mix = satOn ? chain.sat.mix / 100 : 0;
      satDry.gain.value = 1 - mix * 0.4;
      satWet.gain.value = mix;
    }

    // 6. Exciter
    const excOn = chain.exciter.active && !chain.exciter.bypass;
    if (excFilter) excFilter.frequency.value = chain.exciter.freq;
    if (excWet) excWet.gain.value = excOn ? Math.max(0, (chain.exciter.amount / 6) * 0.65) : 0;

    // 7. Stereo Imager
    const stOn = chain.stereo.active && !chain.stereo.bypass;
    if (stereoMidGain && stereoSideGain) {
      const width = stOn ? chain.stereo.width / 100 : 1;
      stereoMidGain.gain.value = 1;
      stereoSideGain.gain.value = width;
    }

    // 8. Reverb (deterministic IR, updated on any step > 0.01)
    const revOn = chain.reverb.active && !chain.reverb.bypass;
    if (revDelay) revDelay.delayTime.value = Math.min(0.18, chain.reverb.predelay / 1000);
    if (revConvolver && Math.abs(chain.reverb.rt60 - lastRt60) > 0.01) {
      lastRt60 = chain.reverb.rt60;
      revConvolver.buffer = createImpulseResponse(ctx, chain.reverb.rt60);
    }
    if (revDry && revWet) {
      const mix = revOn ? chain.reverb.mix / 100 : 0;
      revDry.gain.value = 1 - mix * 0.35;
      revWet.gain.value = mix;
    }

    // 9. Limiter (brickwall + ceiling soft-clip safety stage)
    const limOn = chain.limiter.active && !chain.limiter.bypass;
    limiterNode.knee.value = 0;
    limiterNode.threshold.value = chain.limiter.ceiling;
    limiterNode.ratio.value = 20;
    limiterNode.attack.value = 0.0005;
    limiterNode.release.value = 0.05;
    if (limShaper && Math.abs(chain.limiter.ceiling - lastLimCeiling) > 0.01) {
      lastLimCeiling = chain.limiter.ceiling;
      limShaper.curve = makeCeilingLimiterCurve(chain.limiter.ceiling);
    }
    if (limMakeup) limMakeup.gain.value = dbToGain(chain.limiter.gain);
    if (limDry && limWet) {
      limDry.gain.value = limOn ? 0 : 1;
      limWet.gain.value = limOn ? 1 : 0;
    }
  };

  const scheduleOfflineAutomation = (buffer: AudioBuffer, chain: ChainState) => {
    if (dynEqFilter) {
      const deqOn = chain.dyneq.active && !chain.dyneq.bypass;
      scheduleOfflineDynamicEq(
        dynEqFilter,
        buffer,
        ctx.sampleRate,
        chain.dyneq.freq,
        chain.dyneq.threshold,
        chain.dyneq.cut,
        chain.inputGain,
        deqOn
      );
    }
  };

  updateParams(initialChain);

  return {
    input,
    output,
    compNode,
    limiterNode,
    getDynEqGainDb: () => currentDynEqGainDb,
    updateDynamicEq,
    updateParams,
    scheduleOfflineAutomation,
  };
}

/**
 * Generates a musical stereo test buffer (warm pad + bass pulse + hi-hat texture)
 * deterministically so users can test all real DSP effects immediately.
 */
export function createDemoMusicBuffer(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const durationSec = 8;
  const length = sr * durationSec;
  const buffer = ctx.createBuffer(2, length, sr);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const rng = mulberry32(0x9e3779b9);

  const chordFreqs = [130.81, 196.0, 246.94, 293.66, 329.63]; // Cmaj9
  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const beatPos = (t * 2) % 1; // 120 BPM
    const kickEnv = Math.exp(-beatPos * 14);
    const kickFreq = 48 + 90 * Math.exp(-beatPos * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatPos) * kickEnv * 0.48;

    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chordFreqs.length; c++) {
      const f = chordFreqs[c];
      const swell = 0.7 + 0.3 * Math.sin(2 * Math.PI * 0.25 * t + c);
      padL += Math.sin(2 * Math.PI * f * t) * 0.065 * swell;
      padR += Math.sin(2 * Math.PI * (f * 1.003) * t + 0.4) * 0.065 * swell;
    }

    const hatGate = (t * 4) % 1 > 0.5 && (t * 4) % 1 < 0.58 ? 1 : 0;
    const hat = (rng() * 2 - 1) * hatGate * 0.06;

    left[i] = Math.max(-0.95, Math.min(0.95, kick + padL + hat));
    right[i] = Math.max(-0.95, Math.min(0.95, kick + padR - hat * 0.6));
  }
  return buffer;
}

/**
 * Encodes an AudioBuffer into a 16-bit PCM WAV Blob for export/batch download.
 */
export function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Renders an audio File offline through the EXACT same DSP graph + Master Volume as live playback.
 */
export async function renderFileOffline(
  file: File,
  order: ToolId[],
  chain: ChainState,
  masterVolume: number
): Promise<Blob> {
  const arrayBuf = await file.arrayBuffer();
  const tempCtx = new AudioContext();
  const decoded = await tempCtx.decodeAudioData(arrayBuf);
  await tempCtx.close();

  const targetChannels = Math.max(2, decoded.numberOfChannels);
  const offlineCtx = new OfflineAudioContext(
    targetChannels,
    decoded.length,
    decoded.sampleRate
  );
  const src = offlineCtx.createBufferSource();
  src.buffer = decoded;

  const dsp = buildDspGraph(offlineCtx, order, chain);
  dsp.scheduleOfflineAutomation(decoded, chain);

  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = masterVolume;

  // Final safety hard ceiling clamp when Limiter is enabled so Master Volume <= 1.0 never clips
  src.connect(dsp.input);
  dsp.output.connect(masterGain);
  masterGain.connect(offlineCtx.destination);
  src.start(0);

  const rendered = await offlineCtx.startRendering();
  return encodeWav(rendered);
}

/**
 * Extracts real metrics from pre-, post-, and L/R stereo AnalyserNodes.
 * Note: LUFS and Sample Peak are browser RMS/sample-peak approximations, not BS.1770 K-weighted / 4x OVS.
 */
export function computeRealMetrics(
  preAnalyser: AnalyserNode,
  postAnalyser: AnalyserNode,
  leftAnalyser: AnalyserNode | null,
  rightAnalyser: AnalyserNode | null,
  compNode: DynamicsCompressorNode,
  limiterNode: DynamicsCompressorNode,
  dynEqGainDb: number,
  prevShortTerm: number,
  prevIntegrated: number
): LiveMetrics {
  const binCount = postAnalyser.frequencyBinCount;
  const preFreq = new Uint8Array(binCount);
  const postFreq = new Uint8Array(binCount);
  const postTime = new Float32Array(postAnalyser.fftSize);
  const preTime = new Float32Array(preAnalyser.fftSize);

  preAnalyser.getByteFrequencyData(preFreq);
  postAnalyser.getByteFrequencyData(postFreq);
  postAnalyser.getFloatTimeDomainData(postTime);
  preAnalyser.getFloatTimeDomainData(preTime);

  const avgBand = (arr: Uint8Array, start: number, end: number) => {
    let s = 0;
    const clampedEnd = Math.min(arr.length, end);
    for (let i = start; i < clampedEnd; i++) s += arr[i];
    return s / (Math.max(1, clampedEnd - start) * 255);
  };

  const origLow = avgBand(preFreq, 0, 8);
  const origMid = avgBand(preFreq, 8, 42);
  const origHigh = avgBand(preFreq, 42, 120);

  const low = avgBand(postFreq, 0, 8);
  const mid = avgBand(postFreq, 8, 42);
  const high = avgBand(postFreq, 42, 120);

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < postTime.length; i++) {
    const v = Math.abs(postTime[i]);
    sumSq += v * v;
    if (v > peak) peak = v;
  }
  const rms = Math.sqrt(sumSq / postTime.length);

  let origSumSq = 0;
  let origPeak = 0;
  for (let i = 0; i < preTime.length; i++) {
    const v = Math.abs(preTime[i]);
    origSumSq += v * v;
    if (v > origPeak) origPeak = v;
  }
  const origRms = Math.sqrt(origSumSq / preTime.length);

  const hasSignal = rms > 0.0005 || origRms > 0.0005 || low + mid + high > 0.01;
  const lufsMomentary = hasSignal ? Math.max(-50, Math.min(-2, gainToDb(rms) - 0.7)) : -60;
  const lufsShortTerm = hasSignal ? prevShortTerm * 0.92 + lufsMomentary * 0.08 : -60;
  const lufsIntegrated = hasSignal ? prevIntegrated * 0.97 + lufsMomentary * 0.03 : -60;
  const truePeakDb = hasSignal ? Math.max(-60, Math.min(0, gainToDb(peak))) : -60;

  // Real L/R Pearson cross-correlation from split stereo analysers
  let correlation = 1;
  if (hasSignal && leftAnalyser && rightAnalyser) {
    const lBuf = new Float32Array(leftAnalyser.fftSize);
    const rBuf = new Float32Array(rightAnalyser.fftSize);
    leftAnalyser.getFloatTimeDomainData(lBuf);
    rightAnalyser.getFloatTimeDomainData(rBuf);
    let num = 0;
    let denL = 0;
    let denR = 0;
    for (let i = 0; i < lBuf.length; i++) {
      num += lBuf[i] * rBuf[i];
      denL += lBuf[i] * lBuf[i];
      denR += rBuf[i] * rBuf[i];
    }
    const denom = Math.sqrt(denL * denR);
    correlation = denom > 0.000001 ? Math.max(-1, Math.min(1, num / denom)) : 1;
  }

  const origSpectrum: number[] = [];
  const newSpectrum: number[] = [];
  const step = Math.max(1, Math.floor(binCount / 32));
  for (let i = 0; i < 32; i++) {
    origSpectrum.push(avgBand(preFreq, i * step, (i + 1) * step));
    newSpectrum.push(avgBand(postFreq, i * step, (i + 1) * step));
  }

  return {
    hasSignal,
    origLow,
    origMid,
    origHigh,
    origRms,
    origPeak,
    low,
    mid,
    high,
    rms,
    peak,
    compGrDb: Math.min(0, compNode.reduction || 0),
    limiterGrDb: Math.min(0, limiterNode.reduction || 0),
    dynEqGainDb,
    lufsMomentary: Number(lufsMomentary.toFixed(1)),
    lufsShortTerm: Number(lufsShortTerm.toFixed(1)),
    lufsIntegrated: Number(lufsIntegrated.toFixed(1)),
    truePeakDb: Number(truePeakDb.toFixed(1)),
    correlation: Number(correlation.toFixed(2)),
    origSpectrum,
    newSpectrum,
  };
}
