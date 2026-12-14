/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Square,
  Upload,
  Download,
  Sparkles,
  Sliders,
  FolderArchive,
  RefreshCw,
  Volume2,
  CheckCircle2,
  Music,
  Zap,
  Image as ImageIcon,
  Wand2,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Check,
  Trash2,
  ArrowUp,
  ArrowDown,
  Power,
  Radio,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  ChainState,
  ComplexPreset,
  DEFAULT_TOOL_ORDER,
  INITIAL_CHAIN,
  IndividualPreset,
  STARTER_COMPLEX_PRESETS,
  STARTER_INDIVIDUAL_PRESETS,
  TOOL_META,
  ToolId,
} from './data/presets';
import {
  DspNodes,
  EMPTY_METRICS,
  LiveMetrics,
  buildDspGraph,
  computeRealMetrics,
  createDemoMusicBuffer,
  encodeWav,
  renderFileOffline,
} from './audio/dspEngine';
import { IndicatorVisual } from './components/IndicatorVisual';
import { ToolControls } from './components/ToolControls';

type WorkspaceMode = 'overview' | 'compact' | 'enlarged' | 'eq' | 'presets' | 'batch';
type AbMode = 'original' | 'new' | 'overlay';

const STORAGE_COMPLEX_KEY = 'sonicaura_custom_complex_presets_v1';
const STORAGE_INDIV_KEY = 'sonicaura_custom_indiv_presets_v1';
const STORAGE_STATE_KEY = 'sonicaura_studio_state_v1';

interface SavedStudioState {
  theme: 'dark' | 'light';
  workspaceMode: WorkspaceMode;
  enlargedTool: ToolId;
  abMode: AbMode;
  masterVolume: number;
  toolOrder: ToolId[];
  chain: ChainState;
  activeComplexId: string;
}

function mergeChainState(saved?: Partial<ChainState>): ChainState {
  if (!saved || typeof saved !== 'object') return INITIAL_CHAIN;
  return {
    inputGain: typeof saved.inputGain === 'number' ? saved.inputGain : INITIAL_CHAIN.inputGain,
    eq: { ...INITIAL_CHAIN.eq, ...(saved.eq || {}) },
    comp: { ...INITIAL_CHAIN.comp, ...(saved.comp || {}) },
    limiter: { ...INITIAL_CHAIN.limiter, ...(saved.limiter || {}) },
    stereo: { ...INITIAL_CHAIN.stereo, ...(saved.stereo || {}) },
    sat: { ...INITIAL_CHAIN.sat, ...(saved.sat || {}) },
    exciter: { ...INITIAL_CHAIN.exciter, ...(saved.exciter || {}) },
    mb: { ...INITIAL_CHAIN.mb, ...(saved.mb || {}) },
    reverb: { ...INITIAL_CHAIN.reverb, ...(saved.reverb || {}) },
    dyneq: { ...INITIAL_CHAIN.dyneq, ...(saved.dyneq || {}) },
    lufs: { ...INITIAL_CHAIN.lufs, ...(saved.lufs || {}) },
  };
}

function validateToolOrder(order: unknown): ToolId[] {
  if (!Array.isArray(order) || order.length !== DEFAULT_TOOL_ORDER.length) {
    return DEFAULT_TOOL_ORDER;
  }
  const validSet = new Set<ToolId>(DEFAULT_TOOL_ORDER);
  const seen = new Set<ToolId>();
  for (const item of order) {
    if (!validSet.has(item as ToolId) || seen.has(item as ToolId)) {
      return DEFAULT_TOOL_ORDER;
    }
    seen.add(item as ToolId);
  }
  return order as ToolId[];
}

function loadSavedStudioState(): SavedStudioState {
  const fallback: SavedStudioState = {
    theme: 'dark',
    workspaceMode: 'overview',
    enlargedTool: 'eq',
    abMode: 'overlay',
    masterVolume: 0.85,
    toolOrder: DEFAULT_TOOL_ORDER,
    chain: INITIAL_CHAIN,
    activeComplexId: 'clean-streaming',
  };
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const validModes: WorkspaceMode[] = ['overview', 'compact', 'enlarged', 'eq', 'presets', 'batch'];
    const validAb: AbMode[] = ['original', 'new', 'overlay'];
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      workspaceMode: validModes.includes(parsed.workspaceMode) ? parsed.workspaceMode : fallback.workspaceMode,
      enlargedTool: DEFAULT_TOOL_ORDER.includes(parsed.enlargedTool) ? parsed.enlargedTool : fallback.enlargedTool,
      abMode: validAb.includes(parsed.abMode) ? parsed.abMode : fallback.abMode,
      masterVolume:
        typeof parsed.masterVolume === 'number' && isFinite(parsed.masterVolume)
          ? Math.max(0, Math.min(1.5, parsed.masterVolume))
          : fallback.masterVolume,
      toolOrder: validateToolOrder(parsed.toolOrder),
      chain: mergeChainState(parsed.chain),
      activeComplexId: typeof parsed.activeComplexId === 'string' ? parsed.activeComplexId : fallback.activeComplexId,
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const initialSavedRef = useRef<SavedStudioState | null>(null);
  if (!initialSavedRef.current) {
    initialSavedRef.current = loadSavedStudioState();
  }
  const initialSaved = initialSavedRef.current;

  // Theme & Layout state
  const [theme, setTheme] = useState<'dark' | 'light'>(initialSaved.theme);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(initialSaved.workspaceMode);
  const [enlargedTool, setEnlargedTool] = useState<ToolId>(initialSaved.enlargedTool);
  const [abMode, setAbMode] = useState<AbMode>(initialSaved.abMode);

  // Audio playback state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioName, setAudioName] = useState<string>('Файл не загружен');
  const [audioSourceType, setAudioSourceType] = useState<'none' | 'file' | 'demo'>('none');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [masterVolume, setMasterVolume] = useState<number>(initialSaved.masterVolume);

  // DSP Chain & Order
  const [toolOrder, setToolOrder] = useState<ToolId[]>(initialSaved.toolOrder);
  const [chain, setChain] = useState<ChainState>(initialSaved.chain);

  // Live metrics from real Web Audio AnalyserNodes
  const [metrics, setMetrics] = useState<LiveMetrics>(EMPTY_METRICS);

  // Presets state (starter + persisted custom)
  const [complexPresets, setComplexPresets] = useState<ComplexPreset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_COMPLEX_KEY);
      const custom: ComplexPreset[] = saved ? JSON.parse(saved) : [];
      return [...STARTER_COMPLEX_PRESETS, ...custom];
    } catch {
      return STARTER_COMPLEX_PRESETS;
    }
  });
  const [individualPresets, setIndividualPresets] = useState<IndividualPreset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_INDIV_KEY);
      const custom: IndividualPreset[] = saved ? JSON.parse(saved) : [];
      return [...STARTER_INDIVIDUAL_PRESETS, ...custom];
    } catch {
      return STARTER_INDIVIDUAL_PRESETS;
    }
  });
  const [activeComplexId, setActiveComplexId] = useState<string>(initialSaved.activeComplexId);
  const [newComplexName, setNewComplexName] = useState<string>('');
  const [editingComplexId, setEditingComplexId] = useState<string | null>(null);
  const [editingComplexName, setEditingComplexName] = useState<string>('');
  const [presetFilterTool, setPresetFilterTool] = useState<ToolId | 'all'>('all');

  // Batch & Tags / Cover Art state
  const [batchFiles, setBatchFiles] = useState<
    Array<{ file: File; status: 'pending' | 'processing' | 'done' | 'error'; blob?: Blob }>
  >([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState<boolean>(false);
  const [isExportingSingle, setIsExportingSingle] = useState<boolean>(false);
  const [metadata, setMetadata] = useState({
    title: 'Mastered Track',
    artist: 'Independent Artist',
    album: 'SonicAura Release',
    genre: 'Electronic',
    year: '2026',
  });
  const [coverPrompt, setCoverPrompt] = useState('Minimalist studio vinyl artwork, neon accents');
  const [coverUrl, setCoverUrl] = useState<string>(
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&auto=format&fit=crop&q=80'
  );
  const [isGeneratingCover, setIsGeneratingCover] = useState<boolean>(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Web Audio refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const demoSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const demoBufferRef = useRef<AudioBuffer | null>(null);
  const preGainRef = useRef<GainNode | null>(null);
  const dryMonitorGainRef = useRef<GainNode | null>(null);
  const wetMonitorGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const postTapGainRef = useRef<GainNode | null>(null);
  const postSplitterRef = useRef<ChannelSplitterNode | null>(null);
  const preAnalyserRef = useRef<AnalyserNode | null>(null);
  const postAnalyserRef = useRef<AnalyserNode | null>(null);
  const leftAnalyserRef = useRef<AnalyserNode | null>(null);
  const rightAnalyserRef = useRef<AnalyserNode | null>(null);
  const dspRef = useRef<DspNodes | null>(null);
  const rafRef = useRef<number | null>(null);
  const shortTermRef = useRef<number>(-24);
  const integratedRef = useRef<number>(-24);

  // Latest state refs so rebuilding DSP graph never reads stale closures
  const chainRef = useRef<ChainState>(chain);
  chainRef.current = chain;
  const abModeRef = useRef<AbMode>(abMode);
  abModeRef.current = abMode;
  const masterVolumeRef = useRef<number>(masterVolume);
  masterVolumeRef.current = masterVolume;

  // Persist studio state (theme, volume, order, active states, parameters, mode)
  useEffect(() => {
    try {
      const payload: SavedStudioState = {
        theme,
        workspaceMode,
        enlargedTool,
        abMode,
        masterVolume,
        toolOrder,
        chain,
        activeComplexId,
      };
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(payload));
    } catch {}
  }, [theme, workspaceMode, enlargedTool, abMode, masterVolume, toolOrder, chain, activeComplexId]);

  // Persist custom presets
  useEffect(() => {
    try {
      const custom = complexPresets.filter((p) => p.isCustom);
      localStorage.setItem(STORAGE_COMPLEX_KEY, JSON.stringify(custom));
    } catch {}
  }, [complexPresets]);

  useEffect(() => {
    try {
      const custom = individualPresets.filter((p) => p.isCustom);
      localStorage.setItem(STORAGE_INDIV_KEY, JSON.stringify(custom));
    } catch {}
  }, [individualPresets]);

  // Apply theme & A/B CSS attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.body.setAttribute('data-ab', abMode);
    // Real audio A/B switching without interrupting playback
    if (audioCtxRef.current && dryMonitorGainRef.current && wetMonitorGainRef.current) {
      const now = audioCtxRef.current.currentTime;
      if (abMode === 'original') {
        dryMonitorGainRef.current.gain.setTargetAtTime(1, now, 0.015);
        wetMonitorGainRef.current.gain.setTargetAtTime(0, now, 0.015);
      } else {
        dryMonitorGainRef.current.gain.setTargetAtTime(0, now, 0.015);
        wetMonitorGainRef.current.gain.setTargetAtTime(1, now, 0.015);
      }
    }
  }, [abMode]);

  // Ensure AudioContext & shared routing graph exist
  const ensureAudioGraph = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;

    if (!preGainRef.current) {
      preGainRef.current = ctx.createGain();
      preAnalyserRef.current = ctx.createAnalyser();
      preAnalyserRef.current.fftSize = 512;
      preAnalyserRef.current.smoothingTimeConstant = 0.78;

      postTapGainRef.current = ctx.createGain();
      postTapGainRef.current.channelCount = 2;
      postTapGainRef.current.channelCountMode = 'explicit';

      postAnalyserRef.current = ctx.createAnalyser();
      postAnalyserRef.current.fftSize = 512;
      postAnalyserRef.current.smoothingTimeConstant = 0.78;

      postSplitterRef.current = ctx.createChannelSplitter(2);
      leftAnalyserRef.current = ctx.createAnalyser();
      leftAnalyserRef.current.fftSize = 512;
      rightAnalyserRef.current = ctx.createAnalyser();
      rightAnalyserRef.current.fftSize = 512;

      dryMonitorGainRef.current = ctx.createGain();
      wetMonitorGainRef.current = ctx.createGain();
      masterGainRef.current = ctx.createGain();
      masterGainRef.current.gain.value = masterVolumeRef.current;

      // Initial A/B gains
      dryMonitorGainRef.current.gain.value = abModeRef.current === 'original' ? 1 : 0;
      wetMonitorGainRef.current.gain.value = abModeRef.current === 'original' ? 0 : 1;

      preGainRef.current.connect(preAnalyserRef.current);
      preGainRef.current.connect(dryMonitorGainRef.current);
      dryMonitorGainRef.current.connect(masterGainRef.current);
      wetMonitorGainRef.current.connect(masterGainRef.current);

      postTapGainRef.current.connect(postAnalyserRef.current);
      postTapGainRef.current.connect(postSplitterRef.current);
      postSplitterRef.current.connect(leftAnalyserRef.current, 0);
      postSplitterRef.current.connect(rightAnalyserRef.current, 1);

      masterGainRef.current.connect(ctx.destination);
    }

    // Build or rebuild DSP chain in current toolOrder
    if (dspRef.current) {
      try {
        preGainRef.current?.disconnect(dspRef.current.input);
        dspRef.current.output.disconnect();
      } catch {}
    }

    const dsp = buildDspGraph(ctx, toolOrder, chainRef.current);
    dspRef.current = dsp;
    preGainRef.current.connect(dsp.input);
    dsp.output.connect(postTapGainRef.current!);
    dsp.output.connect(wetMonitorGainRef.current!);

    return ctx;
  }, [toolOrder]); // Rebuilds only when toolOrder changes

  // Rebuild DSP graph when toolOrder changes without stopping playback
  useEffect(() => {
    if (audioCtxRef.current && preGainRef.current) {
      ensureAudioGraph();
    }
  }, [toolOrder, ensureAudioGraph]);

  // Update live DSP parameters when chain changes
  useEffect(() => {
    if (dspRef.current) {
      dspRef.current.updateParams(chain);
    }
  }, [chain]);

  // Update Master Volume
  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(masterVolume, audioCtxRef.current.currentTime, 0.02);
    }
  }, [masterVolume]);

  // Real-time audio metrics + Dynamic EQ envelope loop
  useEffect(() => {
    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);
      if (
        isPlaying &&
        preAnalyserRef.current &&
        postAnalyserRef.current &&
        dspRef.current
      ) {
        dspRef.current.updateDynamicEq(chainRef.current);
        const next = computeRealMetrics(
          preAnalyserRef.current,
          postAnalyserRef.current,
          leftAnalyserRef.current,
          rightAnalyserRef.current,
          dspRef.current.compNode,
          dspRef.current.limiterNode,
          dspRef.current.getDynEqGainDb(),
          shortTermRef.current,
          integratedRef.current
        );
        shortTermRef.current = next.lufsShortTerm;
        integratedRef.current = next.lufsIntegrated;
        setMetrics(next);
      } else {
        setMetrics(EMPTY_METRICS);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying]);

  // Stop any demo oscillator/buffer source
  const stopDemoSource = () => {
    if (demoSrcRef.current) {
      try {
        demoSrcRef.current.stop();
        demoSrcRef.current.disconnect();
      } catch {}
      demoSrcRef.current = null;
    }
  };

  // Start Demo Signal (real Web Audio AudioBuffer through DSP chain)
  const startDemoSignal = async () => {
    const ctx = ensureAudioGraph();
    if (ctx.state === 'suspended') await ctx.resume();

    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
    }
    stopDemoSource();

    if (!demoBufferRef.current) {
      demoBufferRef.current = createDemoMusicBuffer(ctx);
    }
    const src = ctx.createBufferSource();
    src.buffer = demoBufferRef.current;
    src.loop = true;
    src.connect(preGainRef.current!);
    src.start(0);
    demoSrcRef.current = src;

    setAudioSourceType('demo');
    setAudioName('Тестовый сигнал (120 BPM Cmaj9)');
    setDuration(demoBufferRef.current.duration);
    setCurrentTime(0);
    setIsPlaying(true);
    showToast('Тестовый сигнал подключён к реальной DSP-цепочке');
  };

  // Upload local audio file
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ctx = ensureAudioGraph();
    if (ctx.state === 'suspended') await ctx.resume();
    stopDemoSource();

    if (!audioElRef.current) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.loop = true;
      el.addEventListener('timeupdate', () => setCurrentTime(el.currentTime));
      el.addEventListener('loadedmetadata', () => setDuration(el.duration || 0));
      el.addEventListener('ended', () => setIsPlaying(false));
      audioElRef.current = el;
      mediaSrcRef.current = ctx.createMediaElementSource(el);
      mediaSrcRef.current.connect(preGainRef.current!);
    }

    const url = URL.createObjectURL(file);
    audioElRef.current.src = url;
    setAudioFile(file);
    setAudioName(file.name);
    setAudioSourceType('file');
    setMetadata((prev) => ({ ...prev, title: file.name.replace(/\.[^/.]+$/, '') }));

    try {
      await audioElRef.current.play();
      setIsPlaying(true);
      showToast(`Трек "${file.name}" подключён к DSP`);
    } catch {
      setIsPlaying(false);
    }
  };

  // Play / Stop / Pause toggle
  const handlePlayPause = async () => {
    if (audioSourceType === 'none') {
      await startDemoSignal();
      return;
    }

    const ctx = audioCtxRef.current;
    if (ctx && ctx.state === 'suspended') await ctx.resume();

    if (audioSourceType === 'file' && audioElRef.current) {
      if (isPlaying) {
        audioElRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioElRef.current.play();
        setIsPlaying(true);
      }
    } else if (audioSourceType === 'demo') {
      if (isPlaying) {
        stopDemoSource();
        setIsPlaying(false);
      } else {
        await startDemoSignal();
      }
    }
  };

  const handleStop = () => {
    if (audioSourceType === 'file' && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      setCurrentTime(0);
    } else if (audioSourceType === 'demo') {
      stopDemoSource();
    }
    setIsPlaying(false);
  };

  const handleSeek = (val: number) => {
    if (audioSourceType === 'file' && audioElRef.current) {
      audioElRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  // Move tool in mastering chain order
  const moveToolInOrder = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= toolOrder.length) return;
    const next = [...toolOrder];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setToolOrder(next);
  };

  // Apply Complex Preset
  const applyComplexPreset = (preset: ComplexPreset) => {
    setActiveComplexId(preset.id);
    setToolOrder([...preset.order]);
    setChain(JSON.parse(JSON.stringify(preset.chain)));
    showToast(`Применён комплексный пресет: ${preset.name}`);
  };

  // Save Custom Complex Preset
  const saveComplexPreset = () => {
    if (!newComplexName.trim()) return;
    const created: ComplexPreset = {
      id: `custom-cx-${Date.now()}`,
      name: newComplexName.trim(),
      description: 'Пользовательская цепочка мастеринга',
      isCustom: true,
      order: [...toolOrder],
      chain: JSON.parse(JSON.stringify(chain)),
    };
    setComplexPresets((prev) => [...prev, created]);
    setActiveComplexId(created.id);
    setNewComplexName('');
    showToast(`Комплексный пресет "${created.name}" сохранён`);
  };

  // Apply Individual Preset
  const applyIndividualPreset = (preset: IndividualPreset) => {
    setChain((prev) => ({
      ...prev,
      [preset.toolId]: { ...prev[preset.toolId], ...preset.params },
    }));
    showToast(`${TOOL_META[preset.toolId].title}: применён пресет "${preset.name}"`);
  };

  // Save Individual Preset
  const saveIndividualPreset = (toolId: ToolId, name: string) => {
    const currentParams: Record<string, any> = { ...chain[toolId] };
    delete currentParams.active;
    delete currentParams.bypass;
    const created: IndividualPreset = {
      id: `custom-ind-${Date.now()}`,
      toolId,
      name,
      isCustom: true,
      params: currentParams,
    };
    setIndividualPresets((prev) => [...prev, created]);
    showToast(`Пресет "${name}" добавлен для ${TOOL_META[toolId].title}`);
  };

  // Export single mastered WAV (identical DSP chain + Master Volume as live playback)
  const handleExportSingle = async () => {
    if (!audioFile) {
      showToast('Загрузите аудиофайл (MP3/WAV) для экспорта');
      return;
    }
    setIsExportingSingle(true);
    try {
      const wavBlob = await renderFileOffline(audioFile, toolOrder, chain, masterVolume);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${metadata.title || 'mastered'}_SonicAura.wav`;
      a.click();
      showToast('Мастер-файл WAV успешно экспортирован');
    } catch (err: any) {
      showToast('Ошибка экспорта: ' + (err.message || 'Decode error'));
    } finally {
      setIsExportingSingle(false);
    }
  };

  // Batch upload & real offline mastering
  const handleBatchUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const list = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|aac|ogg)$/i.test(f.name)
    );
    setBatchFiles(list.map((f) => ({ file: f, status: 'pending' })));
  };

  const runBatchMastering = async () => {
    setIsBatchProcessing(true);
    for (let i = 0; i < batchFiles.length; i++) {
      setBatchFiles((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, status: 'processing' } : item))
      );
      try {
        const blob = await renderFileOffline(batchFiles[i].file, toolOrder, chain, masterVolume);
        setBatchFiles((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: 'done', blob } : item))
        );
      } catch {
        setBatchFiles((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: 'error' } : item))
        );
      }
    }
    setIsBatchProcessing(false);
    showToast('Групповой мастеринг папки завершён');
  };

  const downloadBatchZip = async () => {
    const zip = new JSZip();
    batchFiles.forEach((item) => {
      if (item.blob) {
        const baseName = item.file.name.replace(/\.[^/.]+$/, '');
        zip.file(`mastered_${baseName}.wav`, item.blob);
      }
    });
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${metadata.album || 'SonicAura_Mastered'}.zip`;
    a.click();
  };

  // AI Cover Art generator
  const handleGenerateCover = async () => {
    setIsGeneratingCover(true);
    try {
      const res = await fetch('/api/gemini/cover-art', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: coverPrompt,
          genre: metadata.genre,
          trackName: metadata.title,
        }),
      });
      const data = await res.json();
      if (data.imageUrl) setCoverUrl(data.imageUrl);
      showToast('Обложка сгенерирована');
    } catch {
      showToast('Не удалось сгенерировать обложку');
    } finally {
      setIsGeneratingCover(false);
    }
  };

  const formatTime = (sec: number) => {
    if (!isFinite(sec) || sec <= 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Metric readout helper for card pill
  const getToolMetricLabel = (toolId: ToolId): string => {
    if (!metrics.hasSignal && toolId !== 'eq' && toolId !== 'limiter' && toolId !== 'stereo') {
      return 'Нет сигнала';
    }
    switch (toolId) {
      case 'eq':
        return `${chain.eq.high >= 0 ? '+' : ''}${chain.eq.high} dB`;
      case 'comp':
        return metrics.hasSignal ? `${metrics.compGrDb.toFixed(1)} dB GR` : 'Нет сигнала';
      case 'limiter':
        return `${chain.limiter.ceiling.toFixed(1)} dBFS`;
      case 'stereo':
        return metrics.hasSignal ? `${chain.stereo.width}% · ${metrics.correlation}` : `${chain.stereo.width}%`;
      case 'sat':
        return `${chain.sat.drive}% Drive`;
      case 'exciter':
        return `+${chain.exciter.amount} dB Air`;
      case 'mb':
        return `${chain.mb.threshold} dB Thr`;
      case 'reverb':
        return `RT60 ${chain.reverb.rt60}s`;
      case 'dyneq':
        return metrics.hasSignal
          ? `${chain.dyneq.freq} Hz · ${metrics.dynEqGainDb.toFixed(1)} dB`
          : `${chain.dyneq.freq} Hz`;
      case 'lufs':
        return metrics.hasSignal ? `~${metrics.lufsIntegrated} LUFS` : 'Нет сигнала';
    }
  };

  const activeComplexPreset = complexPresets.find((p) => p.id === activeComplexId);

  return (
    <div className="app-shell">
      {/* ===================================================================
          TOP CONTROL TOOLBAR (Fits cleanly on 1-2 compact rows)
         =================================================================== */}
      <header className="toolbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Sliders size={16} />
          </div>
          <div>
            <h1>Mastering Studio</h1>
            <span>
              {activeComplexPreset ? activeComplexPreset.name : 'Custom Chain'} ·{' '}
              {metrics.hasSignal ? `~${metrics.lufsIntegrated} LUFS` : 'Нет сигнала'}
            </span>
          </div>
        </div>

        <div className="controls-group">
          {/* Play / Stop */}
          <button onClick={handlePlayPause} className="btn btn-primary" title="Воспроизвести / Пауза">
            <Play size={13} fill={isPlaying ? 'currentColor' : 'none'} />
            <span>{isPlaying ? 'Пауза' : 'Play'}</span>
          </button>
          <button onClick={handleStop} className="btn btn-icon" title="Стоп">
            <Square size={13} />
          </button>

          {/* A/B Comparison */}
          <div className="segmented" role="group" aria-label="Сравнение Было/Стало">
            <button className={`seg-btn ${abMode === 'original' ? 'active' : ''}`} onClick={() => setAbMode('original')}>
              Original
            </button>
            <button className={`seg-btn ${abMode === 'new' ? 'active' : ''}`} onClick={() => setAbMode('new')}>
              Master
            </button>
            <button className={`seg-btn ${abMode === 'overlay' ? 'active' : ''}`} onClick={() => setAbMode('overlay')}>
              Overlay A/B
            </button>
          </div>

          {/* Workspace Mode Switcher */}
          <div className="segmented" role="group" aria-label="Режимы рабочего стола">
            <button className={`seg-btn ${workspaceMode === 'overview' ? 'active' : ''}`} onClick={() => setWorkspaceMode('overview')}>
              Общий вид
            </button>
            <button className={`seg-btn ${workspaceMode === 'compact' ? 'active' : ''}`} onClick={() => setWorkspaceMode('compact')}>
              Сокращенный
            </button>
            <button className={`seg-btn ${workspaceMode === 'enlarged' ? 'active' : ''}`} onClick={() => setWorkspaceMode('enlarged')}>
              Увеличенный
            </button>
            <button className={`seg-btn ${workspaceMode === 'eq' ? 'active' : ''}`} onClick={() => setWorkspaceMode('eq')}>
              Эквалайзер
            </button>
            <button className={`seg-btn ${workspaceMode === 'presets' ? 'active' : ''}`} onClick={() => setWorkspaceMode('presets')}>
              Пресеты
            </button>
            <button className={`seg-btn ${workspaceMode === 'batch' ? 'active' : ''}`} onClick={() => setWorkspaceMode('batch')}>
              Группа и Теги
            </button>
          </div>

          {/* Audio Upload & Test Signal */}
          <input id="audio-upload-input" type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
          <button onClick={() => document.getElementById('audio-upload-input')?.click()} className="btn" title="Загрузить трек">
            <Upload size={13} />
            <span className="max-w-[100px] truncate">{audioFile ? audioFile.name : 'Загрузить'}</span>
          </button>
          <button onClick={startDemoSignal} className="btn" title="Запустить встроенный тестовый сигнал">
            <Radio size={13} />
            <span>Тест-сигнал</span>
          </button>

          {/* Export WAV */}
          <button onClick={handleExportSingle} disabled={isExportingSingle} className="btn" title="Экспорт обработанного трека WAV">
            {isExportingSingle ? <RefreshCw size={13} className="animate-spin" /> : <Download size={13} />}
            <span>Экспорт</span>
          </button>

          {/* Day / Night Theme Toggle */}
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="btn btn-icon"
            title={theme === 'dark' ? 'Переключить на дневную тему' : 'Переключить на ночную тему'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      {/* ===================================================================
          TRANSPORT & TRACK SEEK BAR
         =================================================================== */}
      <section className="surface-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`status-dot ${isPlaying ? '' : audioSourceType === 'none' ? 'idle' : 'paused'}`} />
          <Music size={14} style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-semibold truncate max-w-[240px]" style={{ color: 'var(--text-primary)' }}>
            {audioName}
          </span>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ background: 'var(--bg-surface-2)', color: 'var(--text-secondary)' }}>
            {abMode === 'original' ? 'ЗВУК: ORIGINAL' : 'ЗВУК: MASTER DSP'}
          </span>
        </div>

        <div className="flex-1 flex items-center gap-3 min-w-[200px]">
          <span className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => handleSeek(parseFloat(e.target.value))}
            disabled={audioSourceType !== 'file'}
            className="flex-1 h-1.5 rounded-lg cursor-pointer"
            style={{ accentColor: 'var(--accent)' }}
          />
          <span className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>{formatTime(duration)}</span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>
          <span title="Приближённая оценка громкости по RMS (не сертифицированный BS.1770 K-weighted)">
            ~LUFS: <strong style={{ color: metrics.hasSignal ? 'var(--success)' : 'var(--text-muted)' }}>{metrics.hasSignal ? metrics.lufsIntegrated : 'Нет сигнала'}</strong>
          </span>
          <span title="Sample Peak по временным отсчётам (без 4x oversampling True Peak)">
            Sample Peak: <strong style={{ color: metrics.hasSignal ? 'var(--warning)' : 'var(--text-muted)' }}>{metrics.hasSignal ? `${metrics.truePeakDb} dBFS` : '—'}</strong>
          </span>
        </div>
      </section>

      {/* ===================================================================
          MAIN WORKSPACE + RIGHT MASTER VOLUME FADER
         =================================================================== */}
      <div className="flex gap-3 flex-1 items-start">
        {/* Left/Main Workspace Area */}
        <div className="flex-1 min-w-0">

          {/* MODE 1: OVERVIEW (All 10 indicators + controls, sized cleanly) */}
          {workspaceMode === 'overview' && (
            <div className="indicators-grid-overview">
              {toolOrder.map((toolId, idx) => {
                const meta = TOOL_META[toolId];
                const isActive = toolId === 'lufs' ? true : (chain[toolId] as { active: boolean }).active;
                const isBypass = toolId === 'lufs' ? false : (chain[toolId] as { bypass: boolean }).bypass;
                return (
                  <article key={toolId} className="indicator-card" data-module={toolId}>
                    <div className="card-header">
                      <div className="card-title-wrap">
                        <div className="card-badge">{meta.num}</div>
                        <div className="min-w-0">
                          <div className="card-title">{meta.title}</div>
                          <div className="card-subtitle">{meta.subtitle}</div>
                        </div>
                      </div>
                      <div className="card-actions">
                        <span className="metric-pill">{getToolMetricLabel(toolId)}</span>
                        <button
                          onClick={() => {
                            setEnlargedTool(toolId);
                            setWorkspaceMode('enlarged');
                          }}
                          className="code-btn"
                          title="Увеличить и настроить"
                        >
                          <Maximize2 size={12} />
                        </button>
                      </div>
                    </div>

                    <IndicatorVisual toolId={toolId} chain={chain} metrics={metrics} size="normal" />

                    <div className="card-footer">
                      <div className="flex items-center gap-1">
                        {meta.hasBypass && (
                          <>
                            <button
                              onClick={() =>
                                setChain((prev) => ({
                                  ...prev,
                                  [toolId]: { ...prev[toolId], active: !isActive },
                                }))
                              }
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                              style={{
                                background: isActive ? 'rgba(16,185,129,0.16)' : 'rgba(148,163,184,0.14)',
                                color: isActive ? 'var(--success)' : 'var(--text-muted)',
                              }}
                            >
                              {isActive ? 'ON' : 'OFF'}
                            </button>
                            <button
                              onClick={() =>
                                setChain((prev) => ({
                                  ...prev,
                                  [toolId]: { ...prev[toolId], bypass: !isBypass },
                                }))
                              }
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                              style={{
                                background: isBypass ? 'rgba(245,158,11,0.18)' : 'transparent',
                                color: isBypass ? 'var(--warning)' : 'var(--text-muted)',
                                border: '1px solid var(--border)',
                              }}
                            >
                              BYP
                            </button>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => moveToolInOrder(idx, -1)} className="code-btn" style={{ width: 20, height: 20 }} title="Выше в цепи">
                          <ArrowUp size={10} />
                        </button>
                        <button onClick={() => moveToolInOrder(idx, 1)} className="code-btn" style={{ width: 20, height: 20 }} title="Ниже в цепи">
                          <ArrowDown size={10} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* MODE 2: COMPACT VIEW (All 10 minified live SVG indicators fitting on one screen) */}
          {workspaceMode === 'compact' && (
            <div className="space-y-3">
              <div className="surface-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Сокращенный компактный вид
                  </h2>
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Уменьшенные живые копии всех 10 индикаторов на одном экране. Нажмите на любой для увеличения.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={activeComplexId}
                    onChange={(e) => {
                      const p = complexPresets.find((x) => x.id === e.target.value);
                      if (p) applyComplexPreset(p);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium outline-none"
                    style={{
                      background: 'var(--bg-surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {complexPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        Пресет: {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="indicators-grid-compact">
                {toolOrder.map((toolId) => {
                  const meta = TOOL_META[toolId];
                  const isActive = toolId === 'lufs' ? true : (chain[toolId] as { active: boolean }).active;
                  return (
                    <article
                      key={toolId}
                      className="indicator-card cursor-pointer"
                      data-module={toolId}
                      onClick={() => {
                        setEnlargedTool(toolId);
                        setWorkspaceMode('enlarged');
                      }}
                    >
                      <div className="card-header">
                        <div className="card-title-wrap">
                          <div className="card-badge">{meta.num}</div>
                          <div className="card-title">{meta.title}</div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (toolId === 'lufs') return;
                            setChain((prev) => ({
                              ...prev,
                              [toolId]: { ...prev[toolId], active: !isActive },
                            }));
                          }}
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ background: isActive ? 'var(--success)' : 'var(--text-muted)' }}
                          title={isActive ? 'Включен' : 'Выключен'}
                        />
                      </div>

                      <IndicatorVisual toolId={toolId} chain={chain} metrics={metrics} size="compact" />

                      <div className="card-footer">
                        <span className="font-bold" style={{ color: meta.color }}>
                          {getToolMetricLabel(toolId)}
                        </span>
                        <span className="flex items-center gap-0.5 text-[10px]">
                          <Maximize2 size={10} />
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE 3: ENLARGED VIEW (Large indicator + Full DSP Controls + Module Switcher) */}
          {workspaceMode === 'enlarged' && (
            <div className="space-y-3">
              {/* Quick selector bar for all 10 tools */}
              <div className="surface-panel p-2 flex flex-wrap gap-1.5">
                {toolOrder.map((tId) => {
                  const m = TOOL_META[tId];
                  const selected = enlargedTool === tId;
                  return (
                    <button
                      key={tId}
                      onClick={() => setEnlargedTool(tId)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
                      style={{
                        background: selected ? `${m.color}22` : 'var(--bg-surface-2)',
                        border: `1px solid ${selected ? m.color : 'var(--border)'}`,
                        color: selected ? m.color : 'var(--text-secondary)',
                      }}
                    >
                      <span className="font-mono text-[10px]">{m.num}</span>
                      <span>{m.title}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Enlarged Live Indicator */}
                <div className="lg:col-span-7 indicator-card p-4" data-module={enlargedTool}>
                  <div className="card-header">
                    <div className="card-title-wrap">
                      <div className="card-badge">{TOOL_META[enlargedTool].num}</div>
                      <div>
                        <div className="card-title text-base">{TOOL_META[enlargedTool].title}</div>
                        <div className="card-subtitle">{TOOL_META[enlargedTool].subtitle}</div>
                      </div>
                    </div>
                    <div className="card-actions">
                      <span className="metric-pill text-xs">{getToolMetricLabel(enlargedTool)}</span>
                      <button onClick={() => setWorkspaceMode('overview')} className="btn" title="Вернуться к общему виду">
                        <Minimize2 size={13} />
                        <span>Общий вид</span>
                      </button>
                    </div>
                  </div>
                  <IndicatorVisual toolId={enlargedTool} chain={chain} metrics={metrics} size="enlarged" />
                  <div className="card-footer">
                    <div className="legend">
                      <span className="legend-item"><span className="swatch-orig" />Original</span>
                      <span className="legend-item"><span className="swatch-new" />Mastered</span>
                    </div>
                    <span>{metrics.hasSignal ? `Sample Peak: ${metrics.truePeakDb} dBFS · ~LUFS: ${metrics.lufsMomentary}` : 'Нет сигнала'}</span>
                  </div>
                </div>

                {/* Detailed DSP Parameters + 10 Individual Presets */}
                <div className="lg:col-span-5 surface-panel p-4">
                  <ToolControls
                    toolId={enlargedTool}
                    chain={chain}
                    onChangeChain={setChain}
                    individualPresets={individualPresets}
                    onApplyPreset={applyIndividualPreset}
                    onSavePreset={saveIndividualPreset}
                    onRenamePreset={(id, name) =>
                      setIndividualPresets((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)))
                    }
                    onDeletePreset={(id) =>
                      setIndividualPresets((prev) => prev.filter((p) => p.id !== id))
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* MODE 4: EQ WORKBENCH */}
          {workspaceMode === 'eq' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-7 indicator-card p-4" data-module="eq">
                <div className="card-header">
                  <div className="card-title-wrap">
                    <div className="card-badge">01</div>
                    <div>
                      <div className="card-title text-base">Настройка эквалайзера и спектра</div>
                      <div className="card-subtitle">Сравнение спектра Original vs Master в реальном времени</div>
                    </div>
                  </div>
                  <button
                    onClick={() => setChain({ ...chain, eq: { ...chain.eq, active: !chain.eq.active } })}
                    className="btn"
                    style={{
                      borderColor: chain.eq.active ? 'var(--success)' : 'var(--border)',
                      color: chain.eq.active ? 'var(--success)' : 'var(--text-secondary)',
                    }}
                  >
                    <Power size={13} />
                    <span>{chain.eq.active ? 'EQ ON' : 'EQ OFF'}</span>
                  </button>
                </div>

                <IndicatorVisual toolId="eq" chain={chain} metrics={metrics} size="enlarged" />

                {/* 5-Band Vertical Faders */}
                <div className="grid grid-cols-5 gap-2 pt-2">
                  {[
                    { label: 'Sub 80Hz', key: 'sub' },
                    { label: 'Low 250Hz', key: 'low' },
                    { label: 'Mid 1.2k', key: 'mid' },
                    { label: 'High 5k', key: 'high' },
                    { label: 'Air 12k', key: 'air' },
                  ].map((band) => {
                    const val = (chain.eq as any)[band.key] as number;
                    return (
                      <div key={band.key} className="surface-sub p-2.5 flex flex-col items-center gap-2">
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          {band.label}
                        </span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={val}
                          onChange={(e) =>
                            setChain({
                              ...chain,
                              eq: { ...chain.eq, [band.key]: parseFloat(e.target.value) },
                            })
                          }
                          className="h-28 cursor-pointer [writing-mode:vertical-lr] [direction:rtl]"
                          style={{ accentColor: '#38BDF8' }}
                        />
                        <span className="text-xs font-mono font-bold" style={{ color: 'var(--accent)' }}>
                          {val > 0 ? `+${val}` : val} dB
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 surface-panel p-4">
                <ToolControls
                  toolId="eq"
                  chain={chain}
                  onChangeChain={setChain}
                  individualPresets={individualPresets}
                  onApplyPreset={applyIndividualPreset}
                  onSavePreset={saveIndividualPreset}
                  onRenamePreset={(id, name) =>
                    setIndividualPresets((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)))
                  }
                  onDeletePreset={(id) =>
                    setIndividualPresets((prev) => prev.filter((p) => p.id !== id))
                  }
                />
              </div>
            </div>
          )}

          {/* MODE 5: PRESETS MANAGER (10 Complex Presets + 100 Individual Presets) */}
          {workspaceMode === 'presets' && (
            <div className="space-y-4">
              <div className="surface-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Sparkles size={16} style={{ color: 'var(--warning)' }} />
                      <span>Комплексные мастеринг-пресеты ({complexPresets.length})</span>
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Восстанавливают порядок всех 10 инструментов, параметры и состояния ON / OFF.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newComplexName}
                      onChange={(e) => setNewComplexName(e.target.value)}
                      placeholder="Имя нового комплексного пресета..."
                      className="px-3 py-1.5 rounded-lg text-xs outline-none"
                      style={{
                        background: 'var(--bg-surface-2)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button onClick={saveComplexPreset} className="btn btn-primary">
                      <Check size={13} />
                      <span>Сохранить цепь</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {complexPresets.map((preset) => {
                    const isSelected = activeComplexId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className="surface-sub p-3 flex flex-col justify-between gap-2.5"
                        style={{
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                        }}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            {editingComplexId === preset.id ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (editingComplexName.trim()) {
                                    setComplexPresets((prev) =>
                                      prev.map((p) =>
                                        p.id === preset.id ? { ...p, name: editingComplexName.trim() } : p
                                      )
                                    );
                                  }
                                  setEditingComplexId(null);
                                }}
                                className="flex items-center gap-1 w-full"
                              >
                                <input
                                  value={editingComplexName}
                                  onChange={(e) => setEditingComplexName(e.target.value)}
                                  className="w-full px-1.5 py-0.5 text-xs rounded outline-none"
                                  style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--accent)' }}
                                  autoFocus
                                />
                                <button type="submit" className="text-emerald-500">
                                  <Check size={12} />
                                </button>
                              </form>
                            ) : (
                              <>
                                <h3 className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {preset.name}
                                </h3>
                                {preset.isCustom && (
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    <button
                                      onClick={() => {
                                        setEditingComplexId(preset.id);
                                        setEditingComplexName(preset.name);
                                      }}
                                      className="text-[11px] opacity-60 hover:opacity-100"
                                      title="Переименовать"
                                    >
                                      ✎
                                    </button>
                                    <button
                                      onClick={() =>
                                        setComplexPresets((prev) => prev.filter((p) => p.id !== preset.id))
                                      }
                                      className="text-rose-500 opacity-70 hover:opacity-100"
                                      title="Удалить"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                          <p className="text-[10px] mt-1 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {preset.description}
                          </p>
                        </div>
                        <button
                          onClick={() => applyComplexPreset(preset)}
                          className={`btn w-full justify-center ${isSelected ? 'btn-primary' : ''}`}
                        >
                          {isSelected ? 'Активен' : 'Применить'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Individual Presets Library grouped by tool */}
              <div className="surface-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Библиотека индивидуальных пресетов ({individualPresets.length})
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    <button
                      onClick={() => setPresetFilterTool('all')}
                      className={`seg-btn ${presetFilterTool === 'all' ? 'active' : ''}`}
                      style={{ border: '1px solid var(--border)' }}
                    >
                      Все
                    </button>
                    {DEFAULT_TOOL_ORDER.map((tId) => (
                      <button
                        key={tId}
                        onClick={() => setPresetFilterTool(tId)}
                        className={`seg-btn ${presetFilterTool === tId ? 'active' : ''}`}
                        style={{ border: '1px solid var(--border)' }}
                      >
                        {TOOL_META[tId].title.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-1">
                  {individualPresets
                    .filter((p) => presetFilterTool === 'all' || p.toolId === presetFilterTool)
                    .map((p) => (
                      <button
                        key={p.id}
                        onClick={() => applyIndividualPreset(p)}
                        className="surface-sub p-2 text-left hover:opacity-90 transition-all cursor-pointer"
                      >
                        <div className="text-[10px] font-mono font-bold" style={{ color: TOOL_META[p.toolId].color }}>
                          {TOOL_META[p.toolId].title}
                        </div>
                        <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* MODE 6: BATCH FOLDER MASTERING + TAGS & COVER ART */}
          {workspaceMode === 'batch' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Batch Folder Mastering */}
              <div className="lg:col-span-7 surface-panel p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <FolderArchive size={16} style={{ color: 'var(--accent)' }} />
                      <span>Автоматический мастеринг папки (Batch)</span>
                    </h2>
                    <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Реальный оффлайн-рендеринг всех выбранных треков через активную DSP-цепочку в WAV + ZIP.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="btn btn-primary cursor-pointer">
                      <Upload size={13} />
                      <span>Выбрать файлы / папку</span>
                      <input type="file" multiple accept="audio/*" onChange={handleBatchUpload} className="hidden" />
                    </label>
                    {batchFiles.length > 0 && (
                      <button onClick={runBatchMastering} disabled={isBatchProcessing} className="btn">
                        {isBatchProcessing ? <RefreshCw size={13} className="animate-spin" /> : <Zap size={13} />}
                        <span>{isBatchProcessing ? 'Обработка...' : 'Мастерить всё'}</span>
                      </button>
                    )}
                    {batchFiles.some((f) => f.status === 'done') && (
                      <button onClick={downloadBatchZip} className="btn" style={{ borderColor: 'var(--success)', color: 'var(--success)' }}>
                        <Download size={13} />
                        <span>Скачать ZIP</span>
                      </button>
                    )}
                  </div>
                </div>

                {batchFiles.length === 0 ? (
                  <div className="surface-sub p-10 text-center space-y-2 border-dashed">
                    <FolderArchive size={32} className="mx-auto opacity-40" />
                    <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Выберите аудиофайлы для групповой обработки
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Поддерживаются MP3, WAV, FLAC, AAC, OGG.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {batchFiles.map((item, idx) => (
                      <div key={idx} className="surface-sub px-3 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Music size={14} style={{ color: 'var(--accent)' }} />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {item.file.name}
                            </p>
                            <p className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono font-bold" style={{
                          color:
                            item.status === 'done'
                              ? 'var(--success)'
                              : item.status === 'processing'
                              ? 'var(--warning)'
                              : item.status === 'error'
                              ? 'var(--danger)'
                              : 'var(--text-secondary)',
                        }}>
                          {item.status === 'pending' && 'В очереди'}
                          {item.status === 'processing' && 'Рендеринг...'}
                          {item.status === 'done' && 'Готово (WAV)'}
                          {item.status === 'error' && 'Ошибка'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ID3 Tags & AI Cover Art */}
              <div className="lg:col-span-5 surface-panel p-4 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <ImageIcon size={16} style={{ color: 'var(--accent-2)' }} />
                  <span>ID3 Теги и Обложка релиза</span>
                </h2>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] block mb-1" style={{ color: 'var(--text-secondary)' }}>Название трека</label>
                    <input
                      value={metadata.title}
                      onChange={(e) => setMetadata({ ...metadata, title: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] block mb-1" style={{ color: 'var(--text-secondary)' }}>Исполнитель</label>
                    <input
                      value={metadata.artist}
                      onChange={(e) => setMetadata({ ...metadata, artist: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] block mb-1" style={{ color: 'var(--text-secondary)' }}>Альбом / EP</label>
                    <input
                      value={metadata.album}
                      onChange={(e) => setMetadata({ ...metadata, album: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] block mb-1" style={{ color: 'var(--text-secondary)' }}>Жанр / Год</label>
                    <input
                      value={`${metadata.genre} (${metadata.year})`}
                      onChange={(e) => setMetadata({ ...metadata, genre: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs outline-none"
                      style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div className="flex items-start gap-3 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                  <img
                    src={coverUrl}
                    alt="Cover"
                    className="w-24 h-24 rounded-xl object-cover flex-shrink-0"
                    style={{ border: '1px solid var(--border)' }}
                  />
                  <div className="flex-1 space-y-2">
                    <textarea
                      rows={2}
                      value={coverPrompt}
                      onChange={(e) => setCoverPrompt(e.target.value)}
                      placeholder="Описание обложки..."
                      className="w-full p-2 rounded-lg text-xs outline-none resize-none"
                      style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    />
                    <div className="flex gap-2">
                      <button onClick={handleGenerateCover} disabled={isGeneratingCover} className="btn btn-primary flex-1 justify-center">
                        {isGeneratingCover ? <RefreshCw size={12} className="animate-spin" /> : <Wand2 size={12} />}
                        <span>{isGeneratingCover ? 'Генерация...' : 'AI Обложка'}</span>
                      </button>
                      <label className="btn cursor-pointer">
                        <Upload size={12} />
                        <span>Файл</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) setCoverUrl(URL.createObjectURL(f));
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            RIGHT VERTICAL MASTER VOLUME FADER (Required by spec)
           =================================================================== */}
        <aside
          className="surface-panel p-3 flex flex-col items-center justify-between gap-3 sticky top-20 flex-shrink-0"
          style={{ width: 64, height: 'calc(100vh - 150px)', minHeight: 320, maxHeight: 540 }}
        >
          <div className="flex flex-col items-center gap-1">
            <Volume2 size={16} style={{ color: 'var(--accent)' }} />
            <span className="text-[9px] font-mono font-bold tracking-wider uppercase" style={{ color: 'var(--text-secondary)' }}>
              Master
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center w-full">
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.01}
              value={masterVolume}
              onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
              className="h-full cursor-pointer [writing-mode:vertical-lr] [direction:rtl]"
              style={{ accentColor: 'var(--accent)' }}
              title="Master Volume"
            />
          </div>

          <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
            {Math.round(masterVolume * 100)}%
          </span>
        </aside>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className="fixed bottom-5 right-5 px-4 py-2.5 rounded-xl text-xs font-semibold z-50 flex items-center gap-2 shadow-xl"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--accent)',
            color: 'var(--text-primary)',
          }}
        >
          <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
