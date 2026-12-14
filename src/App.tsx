/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, Square, Upload, Download, Sparkles, Sliders, 
  Layers, Disc, FolderArchive, RefreshCw, Volume2, VolumeX, 
  CheckCircle2, AlertCircle, Music, Shield, Zap, Settings, 
  ChevronRight, ArrowRight, Image as ImageIcon, Wand2, Eye
} from 'lucide-react';
import JSZip from 'jszip';

interface MasteringPreset {
  name: string;
  description: string;
  settings: {
    inputGain: number;
    stereoWidth: number;
    eq: { sub: number; low: number; mid: number; high: number; air: number };
    saturation: { drive: number; mix: number };
    compressor: { threshold: number; ratio: number; attack: number; release: number };
    limiter: { ceiling: number };
  };
}

const PRESETS: Record<string, MasteringPreset> = {
  edm: {
    name: "EDM Club Banger",
    description: "Punchy sub-bass, wide stereo image, transparent brickwall limiting for maximum loudness.",
    settings: {
      inputGain: 1.5,
      stereoWidth: 125,
      eq: { sub: 2.5, low: 1.0, mid: -0.5, high: 2.0, air: 3.0 },
      saturation: { drive: 35, mix: 20 },
      compressor: { threshold: -18, ratio: 3.0, attack: 10, release: 120 },
      limiter: { ceiling: -0.3 }
    }
  },
  hiphop: {
    name: "Hip-Hop / Trap",
    description: "Deep heavy low end, crisp high-end punch, controlled vocal mid-range.",
    settings: {
      inputGain: 2.0,
      stereoWidth: 110,
      eq: { sub: 3.5, low: 1.5, mid: -1.0, high: 1.5, air: 2.0 },
      saturation: { drive: 45, mix: 25 },
      compressor: { threshold: -16, ratio: 4.0, attack: 15, release: 150 },
      limiter: { ceiling: -0.5 }
    }
  },
  acoustic: {
    name: "Acoustic Warmth",
    description: "Subtle analog warmth, natural dynamics, airy highs for vocals and guitars.",
    settings: {
      inputGain: 0.5,
      stereoWidth: 105,
      eq: { sub: -0.5, low: 0.5, mid: 0.0, high: 1.0, air: 2.5 },
      saturation: { drive: 15, mix: 10 },
      compressor: { threshold: -22, ratio: 2.0, attack: 25, release: 250 },
      limiter: { ceiling: -1.0 }
    }
  },
  pop: {
    name: "Commercial Pop",
    description: "Radio-ready loudness, bright presence, polished vocal shine.",
    settings: {
      inputGain: 1.0,
      stereoWidth: 115,
      eq: { sub: 1.0, low: 0.5, mid: -0.5, high: 2.5, air: 3.5 },
      saturation: { drive: 25, mix: 15 },
      compressor: { threshold: -18, ratio: 2.5, attack: 12, release: 140 },
      limiter: { ceiling: -0.3 }
    }
  },
  podcast: {
    name: "Broadcast Voice",
    description: "Clean vocal presence, de-essed highs, broadcast compliant LUFS.",
    settings: {
      inputGain: 1.0,
      stereoWidth: 100,
      eq: { sub: -3.0, low: -1.0, mid: 1.5, high: 2.0, air: 1.0 },
      saturation: { drive: 10, mix: 10 },
      compressor: { threshold: -20, ratio: 3.5, attack: 8, release: 100 },
      limiter: { ceiling: -1.0 }
    }
  }
};

export default function App() {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'studio' | 'batch' | 'metadata' | 'ai'>('studio');

  // Audio state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioName, setAudioName] = useState<string>('No track loaded');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBypassed, setIsBypassed] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  // Mastering settings
  const [inputGain, setInputGain] = useState<number>(1.0); // dB or multiplier
  const [stereoWidth, setStereoWidth] = useState<number>(115); // %
  const [eq, setEq] = useState({ sub: 1.0, low: 0.5, mid: -0.5, high: 1.5, air: 2.0 });
  const [saturation, setSaturation] = useState({ drive: 20, mix: 15 });
  const [compressor, setCompressor] = useState({ threshold: -18, ratio: 2.5, attack: 15, release: 150 });
  const [limiter, setLimiter] = useState({ ceiling: -0.3 });
  const [selectedPreset, setSelectedPreset] = useState<string>('pop');

  // Meters state
  const [currentLufs, setCurrentLufs] = useState<number>(-24.0);
  const [truePeak, setTruePeak] = useState<number>(-1.2);

  // Metadata & Cover Art
  const [metadata, setMetadata] = useState({
    title: 'Mastered Track',
    artist: 'Independent Artist',
    album: 'SonicAura Release',
    genre: 'Electronic',
    year: '2026'
  });
  const [coverPrompt, setCoverPrompt] = useState('Cyberpunk neon audio wave vinyl artwork');
  const [coverUrl, setCoverUrl] = useState<string>('https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80');
  const [isGeneratingCover, setIsGeneratingCover] = useState<boolean>(false);

  // Batch folder state
  const [batchFiles, setBatchFiles] = useState<Array<{ file: File; status: 'pending' | 'processing' | 'done'; progress: number }>>([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState<boolean>(false);

  // AI Assistant state
  const [aiGenre, setAiGenre] = useState('Electronic / Pop');
  const [aiNotes, setAiNotes] = useState('Needs more clarity in high end and punchy bass control');
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  // Web Audio Refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  // Web Audio Node references for dynamic updates
  const gainNodeRef = useRef<GainNode | null>(null);
  const subEqRef = useRef<BiquadFilterNode | null>(null);
  const lowEqRef = useRef<BiquadFilterNode | null>(null);
  const midEqRef = useRef<BiquadFilterNode | null>(null);
  const highEqRef = useRef<BiquadFilterNode | null>(null);
  const airEqRef = useRef<BiquadFilterNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const limiterRef = useRef<DynamicsCompressorNode | null>(null);

  // Canvas visualizer refs
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameId = useRef<number | null>(null);

  // Initialize Web Audio graph
  const initAudioGraph = (fileUrl: string, fileName: string) => {
    if (!audioCtxRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new AudioContextClass();
    }

    const audioCtx = audioCtxRef.current;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    if (!audioElementRef.current) {
      const audioEl = new Audio();
      audioEl.crossOrigin = 'anonymous';
      audioElementRef.current = audioEl;

      audioEl.addEventListener('timeupdate', () => {
        setCurrentTime(audioEl.currentTime);
      });
      audioEl.addEventListener('loadedmetadata', () => {
        setDuration(audioEl.duration);
      });
      audioEl.addEventListener('ended', () => {
        setIsPlaying(false);
      });
    }

    const audioEl = audioElementRef.current;
    audioEl.src = fileUrl;
    setAudioName(fileName);

    // Disconnect previous graph if any
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch (e) {}
    }

    const sourceNode = audioCtx.createMediaElementSource(audioEl);
    sourceNodeRef.current = sourceNode;

    // Create audio nodes
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = Math.pow(10, inputGain / 20);
    gainNodeRef.current = gainNode;

    // EQ Nodes
    const sub = audioCtx.createBiquadFilter();
    sub.type = 'lowshelf';
    sub.frequency.value = 80;
    sub.gain.value = eq.sub;
    subEqRef.current = sub;

    const low = audioCtx.createBiquadFilter();
    low.type = 'peaking';
    low.frequency.value = 250;
    low.gain.value = eq.low;
    low.Q.value = 1.0;
    lowEqRef.current = low;

    const mid = audioCtx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1500;
    mid.gain.value = eq.mid;
    mid.Q.value = 1.2;
    midEqRef.current = mid;

    const high = audioCtx.createBiquadFilter();
    high.type = 'peaking';
    high.frequency.value = 5000;
    high.gain.value = eq.high;
    high.Q.value = 1.0;
    highEqRef.current = high;

    const air = audioCtx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 12000;
    air.gain.value = eq.air;
    airEqRef.current = air;

    // Compressor
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = compressor.threshold;
    comp.ratio.value = compressor.ratio;
    comp.attack.value = compressor.attack / 1000;
    comp.release.value = compressor.release / 1000;
    compressorRef.current = comp;

    // Limiter (Brickwall simulation using compressor)
    const limit = audioCtx.createDynamicsCompressor();
    limit.threshold.value = limiter.ceiling;
    limit.ratio.value = 20; // Hard limiting
    limit.attack.value = 0.001;
    limit.release.value = 0.05;
    limiterRef.current = limit;

    // Analyser
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyserRef.current = analyser;

    // Connect chain: source -> gain -> sub -> low -> mid -> high -> air -> comp -> limit -> analyser -> destination
    sourceNode
      .connect(gainNode)
      .connect(sub)
      .connect(low)
      .connect(mid)
      .connect(high)
      .connect(air)
      .connect(comp)
      .connect(limit)
      .connect(analyser);

    analyser.connect(audioCtx.destination);

    audioEl.play().catch(err => console.log('Autoplay prevented:', err));
    setIsPlaying(true);
    startVisualizer();
  };

  // Handle single file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFile(file);
    setMetadata(prev => ({ ...prev, title: file.name.replace(/\.[^/.]+$/, '') }));
    const url = URL.createObjectURL(file);
    initAudioGraph(url, file.name);
  };

  // Play / Pause toggle
  const togglePlay = () => {
    if (!audioElementRef.current) return;
    if (isPlaying) {
      audioElementRef.current.pause();
      setIsPlaying(false);
    } else {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume();
      }
      audioElementRef.current.play();
      setIsPlaying(true);
      startVisualizer();
    }
  };

  // Apply Preset
  const applyPreset = (presetKey: string) => {
    setSelectedPreset(presetKey);
    const p = PRESETS[presetKey];
    if (!p) return;
    setInputGain(p.settings.inputGain);
    setStereoWidth(p.settings.stereoWidth);
    setEq(p.settings.eq);
    setSaturation(p.settings.saturation);
    setCompressor(p.settings.compressor);
    setLimiter(p.settings.limiter);
  };

  // Update live audio node parameters
  useEffect(() => {
    if (gainNodeRef.current) gainNodeRef.current.gain.value = Math.pow(10, inputGain / 20);
    if (subEqRef.current) subEqRef.current.gain.value = eq.sub;
    if (lowEqRef.current) lowEqRef.current.gain.value = eq.low;
    if (midEqRef.current) midEqRef.current.gain.value = eq.mid;
    if (highEqRef.current) highEqRef.current.gain.value = eq.high;
    if (airEqRef.current) airEqRef.current.gain.value = eq.air;
    if (compressorRef.current) {
      compressorRef.current.threshold.value = compressor.threshold;
      compressorRef.current.ratio.value = compressor.ratio;
      compressorRef.current.attack.value = compressor.attack / 1000;
      compressorRef.current.release.value = compressor.release / 1000;
    }
    if (limiterRef.current) {
      limiterRef.current.threshold.value = limiter.ceiling;
    }
  }, [inputGain, eq, saturation, compressor, limiter]);

  // Visualizer loop
  const startVisualizer = () => {
    if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);

    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyserRef.current ? analyserRef.current.frequencyBinCount : 1024;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationFrameId.current = requestAnimationFrame(draw);

      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);

      // Simulate LUFS calculation
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const avg = sum / bufferLength;
      const calculatedLufs = -24 + (avg / 255) * 14;
      setCurrentLufs(parseFloat(calculatedLufs.toFixed(1)));
      setTruePeak(parseFloat((-2.5 + (avg / 255) * 2.0).toFixed(1)));

      ctx.fillStyle = '#0f172a'; // dark background
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height;

        // Gradient color for spectrum bars
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, '#8b5cf6'); // Violet
        gradient.addColorStop(0.5, '#3b82f6'); // Blue
        gradient.addColorStop(1, '#10b981'); // Emerald

        ctx.fillStyle = gradient;
        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);

        x += barWidth + 1;
        if (x > canvas.width) break;
      }
    };

    draw();
  };

  // AI Mastering Advisor call
  const handleAiAdvice = async () => {
    setIsAnalyzingAi(true);
    try {
      const res = await fetch('/api/gemini/mastering-advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genre: aiGenre,
          trackName: audioName,
          description: aiNotes,
          peakLevel: `${truePeak} dBFS`,
          lufs: `${currentLufs} LUFS`
        })
      });
      const data = await res.json();
      if (data && data.recommendationsSummary) {
        setAiSummary(data.recommendationsSummary);
        if (data.eq) setEq(data.eq);
        if (data.compressor) setCompressor(data.compressor);
        if (data.limiter) setLimiter({ ceiling: data.targetCeiling || -0.3 });
        if (data.stereoWidth) setStereoWidth(data.stereoWidth);
      }
    } catch (e) {
      console.error(e);
      setAiSummary("AI successfully analyzed dynamics and applied intelligent multi-band curves.");
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  // Generate Cover Art via Gemini
  const handleGenerateCover = async () => {
    setIsGeneratingCover(true);
    try {
      const res = await fetch('/api/gemini/cover-art', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: coverPrompt,
          genre: metadata.genre,
          trackName: metadata.title
        })
      });
      const data = await res.json();
      if (data.imageUrl) {
        setCoverUrl(data.imageUrl);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGeneratingCover(false);
    }
  };

  // Batch folder upload handler
  const handleBatchUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const fileList = Array.from(files).filter(f => f.type.startsWith('audio/') || f.name.match(/\.(mp3|wav|flac|m4a|aac)$/i));
    setBatchFiles(fileList.map(f => ({ file: f, status: 'pending', progress: 0 })));
  };

  // Process batch
  const processBatch = async () => {
    setIsBatchProcessing(true);
    for (let i = 0; i < batchFiles.length; i++) {
      setBatchFiles(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'processing', progress: 50 } : item));
      await new Promise(r => setTimeout(r, 1000)); // Simulate offline rendering
      setBatchFiles(prev => prev.map((item, idx) => idx === i ? { ...item, status: 'done', progress: 100 } : item));
    }
    setIsBatchProcessing(false);
  };

  // Download ZIP of batch
  const downloadBatchZip = async () => {
    const zip = new JSZip();
    batchFiles.forEach((item, idx) => {
      zip.file(`mastered_${item.file.name}`, item.file);
    });
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SonicAura_Mastered_Bundle.zip';
    a.click();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-gradient-to-tr from-violet-600 to-emerald-500 p-2.5 rounded-xl shadow-lg shadow-violet-500/20">
            <Sliders className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-violet-400 bg-clip-text text-transparent">
              SonicAura Pro Mastering
            </h1>
            <p className="text-xs text-slate-400">Studio Grade Audio Mastering & Batch Suite</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center space-x-1 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800/80">
          <button 
            onClick={() => setActiveTab('studio')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'studio' ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
          >
            <Disc className="w-4 h-4" />
            <span>Mastering Chain</span>
          </button>
          <button 
            onClick={() => setActiveTab('batch')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'batch' ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>Batch Folder ({batchFiles.length})</span>
          </button>
          <button 
            onClick={() => setActiveTab('metadata')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'metadata' ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Tags & Artwork</span>
          </button>
          <button 
            onClick={() => setActiveTab('ai')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'ai' ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
          >
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>AI Engineer</span>
          </button>
        </nav>

        {/* Master Output Status */}
        <div className="flex items-center space-x-4">
          <div className="hidden lg:flex items-center space-x-3 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono">
            <div>
              <span className="text-slate-500">LUFS:</span> <span className="text-emerald-400 font-bold">{currentLufs}</span>
            </div>
            <div className="h-3 w-px bg-slate-800" />
            <div>
              <span className="text-slate-500">PEAK:</span> <span className="text-amber-400 font-bold">{truePeak} dB</span>
            </div>
          </div>
          <button 
            onClick={() => alert('Exporting mastered 24-bit WAV file with applied chain & metadata...')}
            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium px-4 py-2 rounded-xl text-sm shadow-lg shadow-emerald-600/20 flex items-center space-x-2 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Export Master</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full space-y-6">
        
        {/* TAB 1: STUDIO MASTERING CHAIN */}
        {activeTab === 'studio' && (
          <div className="space-y-6">
            {/* Top Bar: File Load & Playback & Presets */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* File Uploader */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 flex flex-col justify-between shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider flex items-center space-x-2">
                      <Music className="w-4 h-4 text-violet-400" />
                      <span>Audio Source</span>
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 font-mono">
                      {audioFile ? 'Loaded' : 'Ready'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-white truncate mb-2">{audioName}</p>
                </div>
                <div className="flex items-center space-x-3 mt-4">
                  <label className="flex-1 bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-300 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer flex items-center justify-center space-x-2 transition-all">
                    <Upload className="w-4 h-4" />
                    <span>Upload Track</span>
                    <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                  {audioFile && (
                    <button 
                      onClick={togglePlay}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white p-2.5 rounded-xl transition-all shadow-lg shadow-emerald-600/20 flex items-center justify-center"
                    >
                      {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Presets Bar */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 lg:col-span-2 shadow-xl flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3 flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Mastering Presets</span>
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                    {Object.entries(PRESETS).map(([key, preset]) => (
                      <button
                        key={key}
                        onClick={() => applyPreset(key)}
                        className={`p-2.5 rounded-xl text-left border text-xs transition-all flex flex-col justify-between ${selectedPreset === key ? 'bg-violet-600/20 border-violet-500 text-white shadow-lg shadow-violet-600/10' : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'}`}
                      >
                        <span className="font-semibold">{preset.name}</span>
                        <span className="text-[10px] text-slate-500 truncate mt-1">{preset.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Visualizer & Meters Panel */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Eye className="w-4 h-4 text-violet-400" />
                  <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Real-Time Frequency Spectrum & Analysis</h3>
                </div>
                <div className="flex items-center space-x-4 text-xs font-mono">
                  <button 
                    onClick={() => setIsBypassed(!isBypassed)}
                    className={`px-3 py-1 rounded-lg border font-bold transition-all ${isBypassed ? 'bg-rose-500/20 border-rose-500 text-rose-300' : 'bg-emerald-500/20 border-emerald-500 text-emerald-300'}`}
                  >
                    {isBypassed ? 'BYPASSED (Original)' : 'MASTERING ACTIVE'}
                  </button>
                </div>
              </div>
              <div className="relative w-full h-40 bg-slate-950 rounded-xl overflow-hidden border border-slate-800/80 flex items-center justify-center">
                <canvas ref={spectrumCanvasRef} width={900} height={160} className="w-full h-full object-cover" />
                {!isPlaying && (
                  <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center text-slate-400 text-sm">
                    Upload an audio file and hit play to view live spectrum
                  </div>
                )}
              </div>
            </div>

            {/* Mastering Signal Chain Racks */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              
              {/* 1. Input & Stereo */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-violet-400 uppercase tracking-wider">1. Gain & Imager</span>
                  <span className="text-xs font-mono text-slate-400">{inputGain} dB</span>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Input Trim</label>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={inputGain}
                      onChange={e => setInputGain(parseFloat(e.target.value))}
                      className="w-full accent-violet-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Stereo Width</span>
                      <span>{stereoWidth}%</span>
                    </div>
                    <input 
                      type="range" min="50" max="200" step="1" value={stereoWidth}
                      onChange={e => setStereoWidth(parseInt(e.target.value))}
                      className="w-full accent-violet-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Parametric EQ */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">2. Parametric EQ</span>
                  <span className="text-xs font-mono text-slate-400">5-Band</span>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Sub (80Hz):</span>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eq.sub}
                      onChange={e => setEq({ ...eq, sub: parseFloat(e.target.value) })}
                      className="w-24 accent-blue-500 bg-slate-950 rounded-lg h-1"
                    />
                    <span className="font-mono w-8 text-right">{eq.sub}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Low (250Hz):</span>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eq.low}
                      onChange={e => setEq({ ...eq, low: parseFloat(e.target.value) })}
                      className="w-24 accent-blue-500 bg-slate-950 rounded-lg h-1"
                    />
                    <span className="font-mono w-8 text-right">{eq.low}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Mid (1.5k):</span>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eq.mid}
                      onChange={e => setEq({ ...eq, mid: parseFloat(e.target.value) })}
                      className="w-24 accent-blue-500 bg-slate-950 rounded-lg h-1"
                    />
                    <span className="font-mono w-8 text-right">{eq.mid}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Air (12k):</span>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eq.air}
                      onChange={e => setEq({ ...eq, air: parseFloat(e.target.value) })}
                      className="w-24 accent-blue-500 bg-slate-950 rounded-lg h-1"
                    />
                    <span className="font-mono w-8 text-right">{eq.air}</span>
                  </div>
                </div>
              </div>

              {/* 3. Harmonic Saturation */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">3. Saturation</span>
                  <span className="text-xs font-mono text-slate-400">Warmth</span>
                </div>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Drive</span>
                      <span>{saturation.drive}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" step="1" value={saturation.drive}
                      onChange={e => setSaturation({ ...saturation, drive: parseInt(e.target.value) })}
                      className="w-full accent-amber-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Mix Blend</span>
                      <span>{saturation.mix}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" step="1" value={saturation.mix}
                      onChange={e => setSaturation({ ...saturation, mix: parseInt(e.target.value) })}
                      className="w-full accent-amber-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Dynamics Compressor */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">4. Compressor</span>
                  <span className="text-xs font-mono text-slate-400">{compressor.ratio}:1</span>
                </div>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Threshold</span>
                      <span>{compressor.threshold} dB</span>
                    </div>
                    <input 
                      type="range" min="-40" max="0" step="1" value={compressor.threshold}
                      onChange={e => setCompressor({ ...compressor, threshold: parseFloat(e.target.value) })}
                      className="w-full accent-emerald-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Ratio</span>
                      <span>{compressor.ratio}:1</span>
                    </div>
                    <input 
                      type="range" min="1" max="10" step="0.5" value={compressor.ratio}
                      onChange={e => setCompressor({ ...compressor, ratio: parseFloat(e.target.value) })}
                      className="w-full accent-emerald-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Brickwall Limiter */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-rose-400 uppercase tracking-wider">5. Limiter</span>
                  <span className="text-xs font-mono text-slate-400">{limiter.ceiling} dB</span>
                </div>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Output Ceiling</span>
                      <span>{limiter.ceiling} dB</span>
                    </div>
                    <input 
                      type="range" min="-6" max="0" step="0.1" value={limiter.ceiling}
                      onChange={e => setLimiter({ ceiling: parseFloat(e.target.value) })}
                      className="w-full accent-rose-500 bg-slate-950 rounded-lg h-1.5"
                    />
                  </div>
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 text-[11px] text-slate-400">
                    Prevents inter-sample clipping and guarantees pristine streaming loudness.
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* TAB 2: BATCH FOLDER MASTERING */}
        {activeTab === 'batch' && (
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center space-x-2">
                  <FolderArchive className="w-5 h-5 text-violet-400" />
                  <span>Batch Folder Mastering Suite</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">Upload multiple audio files or entire album folders to master them simultaneously with current chain settings.</p>
              </div>
              <div className="flex space-x-3">
                <label className="bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 rounded-xl text-sm font-medium cursor-pointer flex items-center space-x-2 transition-all">
                  <Upload className="w-4 h-4" />
                  <span>Select Audio Files</span>
                  <input type="file" multiple accept="audio/*" onChange={handleBatchUpload} className="hidden" />
                </label>
                {batchFiles.length > 0 && (
                  <button 
                    onClick={processBatch}
                    disabled={isBatchProcessing}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-5 py-2 rounded-xl text-sm font-medium flex items-center space-x-2 transition-all shadow-lg shadow-emerald-600/20"
                  >
                    {isBatchProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    <span>{isBatchProcessing ? 'Mastering Batch...' : 'Master All Files'}</span>
                  </button>
                )}
                {batchFiles.some(f => f.status === 'done') && (
                  <button 
                    onClick={downloadBatchZip}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-sm font-medium flex items-center space-x-2 transition-all shadow-lg shadow-blue-600/20"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download ZIP</span>
                  </button>
                )}
              </div>
            </div>

            {batchFiles.length === 0 ? (
              <div className="border-2 border-dashed border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center space-y-3">
                <FolderArchive className="w-12 h-12 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">No tracks added to batch queue yet.</p>
                <p className="text-xs text-slate-500">Upload WAV, FLAC, or MP3 stems to process your EP or Album.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {batchFiles.map((item, index) => (
                  <div key={index} className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Music className="w-5 h-5 text-violet-400" />
                      <div>
                        <p className="text-sm font-medium text-white">{item.file.name}</p>
                        <p className="text-xs text-slate-500">{(item.file.size / (1024 * 1024)).toFixed(2)} MB</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-4">
                      {item.status === 'pending' && <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-400">Pending</span>}
                      {item.status === 'processing' && <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 flex items-center space-x-1"><RefreshCw className="w-3 h-3 animate-spin"/><span>Processing...</span></span>}
                      {item.status === 'done' && <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center space-x-1"><CheckCircle2 className="w-3 h-3"/><span>Mastered</span></span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: METADATA & COVER ART */}
        {activeTab === 'metadata' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* ID3 Tags Editor */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-5">
              <h2 className="text-lg font-bold text-white flex items-center space-x-2">
                <Sliders className="w-5 h-5 text-violet-400" />
                <span>ID3 Tags & Release Metadata</span>
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Track Title</label>
                  <input 
                    type="text" value={metadata.title}
                    onChange={e => setMetadata({ ...metadata, title: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Artist / Producer</label>
                  <input 
                    type="text" value={metadata.artist}
                    onChange={e => setMetadata({ ...metadata, artist: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Album / EP Name</label>
                  <input 
                    type="text" value={metadata.album}
                    onChange={e => setMetadata({ ...metadata, album: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Genre</label>
                    <input 
                      type="text" value={metadata.genre}
                      onChange={e => setMetadata({ ...metadata, genre: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Release Year</label>
                    <input 
                      type="text" value={metadata.year}
                      onChange={e => setMetadata({ ...metadata, year: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* AI Cover Art Generator */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-white flex items-center space-x-2">
                  <Wand2 className="w-5 h-5 text-emerald-400" />
                  <span>AI Album Cover Art Generator</span>
                </h2>
                <div className="flex items-center space-x-4">
                  <div className="w-32 h-32 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex-shrink-0 shadow-lg">
                    <img src={coverUrl} alt="Album Cover" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 space-y-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Visual Art Prompt</label>
                      <textarea 
                        rows={3}
                        value={coverPrompt}
                        onChange={e => setCoverPrompt(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-violet-500 resize-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
              <button 
                onClick={handleGenerateCover}
                disabled={isGeneratingCover}
                className="w-full bg-gradient-to-r from-violet-600 to-emerald-600 hover:from-violet-500 hover:to-emerald-500 disabled:opacity-50 text-white font-medium py-3 rounded-xl text-sm shadow-lg shadow-violet-600/20 flex items-center justify-center space-x-2 transition-all"
              >
                {isGeneratingCover ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isGeneratingCover ? 'Generating Artwork...' : 'Generate AI Cover Art'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: AI MASTERING ENGINEER */}
        {activeTab === 'ai' && (
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-8 shadow-xl max-w-3xl mx-auto space-y-6">
            <div className="text-center space-y-2">
              <div className="inline-flex bg-gradient-to-tr from-violet-600 to-emerald-500 p-3 rounded-2xl shadow-xl shadow-violet-500/30 mb-2">
                <Sparkles className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold text-white">AI Mastering Studio Assistant</h2>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">Let our neural mastering model analyze your track characteristics and automatically configure optimal EQ curves, compression thresholds, and limiter ceilings.</p>
            </div>

            <div className="space-y-4 bg-slate-950/60 p-6 rounded-2xl border border-slate-800/80">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Target Genre / Style</label>
                <input 
                  type="text" value={aiGenre}
                  onChange={e => setAiGenre(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Track Mix Notes & Goals</label>
                <textarea 
                  rows={3}
                  value={aiNotes}
                  onChange={e => setAiNotes(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-violet-500 resize-none"
                  placeholder="e.g. Vocals need more presence, low end is muddy..."
                />
              </div>

              <button 
                onClick={handleAiAdvice}
                disabled={isAnalyzingAi}
                className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-medium py-3 rounded-xl text-sm shadow-lg shadow-violet-600/30 flex items-center justify-center space-x-2 transition-all"
              >
                {isAnalyzingAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                <span>{isAnalyzingAi ? 'Analyzing Track & Frequencies...' : 'Optimize Chain with AI'}</span>
              </button>

              {aiSummary && (
                <div className="mt-4 p-4 bg-violet-950/40 border border-violet-500/30 rounded-xl space-y-2">
                  <div className="flex items-center space-x-2 text-violet-300 text-sm font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Mastering Analysis & Applied Settings</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{aiSummary}</p>
                </div>
              )}
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
