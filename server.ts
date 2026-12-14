import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '50mb' }));

  // Initialize Google GenAI client server-side
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // API endpoint for AI Mastering Advice
  app.post('/api/gemini/mastering-advice', async (req, res) => {
    try {
      const { genre, trackName, description, peakLevel, lufs } = req.body;
      const prompt = `You are a professional senior mastering engineer. Analyze the following track details and provide precise mastering parameters for a digital audio chain (Parametric EQ, Compressor, Limiter, Saturation, Stereo Imager).
Track Name: ${trackName || 'Untitled'}
Genre: ${genre || 'Pop / Electronic'}
User notes / description: ${description || 'None'}
Current Peak Level: ${peakLevel || '-3 dB'}
Current LUFS: ${lufs || '-18 LUFS'}

Return ONLY a valid JSON object with the following structure:
{
  "recommendationsSummary": "Short expert review...",
  "targetLufs": -14,
  "targetCeiling": -0.3,
  "eq": {
    "subGain": 0,
    "lowGain": 0.5,
    "midGain": -0.5,
    "highGain": 1.2,
    "airGain": 2.0
  },
  "compressor": {
    "threshold": -16,
    "ratio": 2.5,
    "attack": 15,
    "release": 150
  },
  "saturation": {
    "drive": 20,
    "mix": 15
  },
  "stereoWidth": 115
}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });

      const text = response.text || '{}';
      const data = JSON.parse(text);
      res.json(data);
    } catch (error: any) {
      console.error('Gemini mastering advice error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate AI mastering advice' });
    }
  });

  // API endpoint for AI Cover Art generation using gemini-3.1-flash-lite-image or similar
  app.post('/api/gemini/cover-art', async (req, res) => {
    try {
      const { prompt: userPrompt, genre, trackName } = req.body;
      const fullPrompt = `Stunning professional vinyl record or digital album cover art for a music track titled "${trackName || 'Single'}" in the genre "${genre || 'Electronic Music'}". Visual theme: ${userPrompt || 'Futuristic neon cyberpunk abstract minimal vibe, 4k resolution, release ready'}.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: fullPrompt,
        config: {
          imageConfig: {
            aspectRatio: '1:1',
          },
        },
      });

      // Extract image data from parts if returned
      let imageUrl = '';
      const candidate = response.candidates?.[0];
      if (candidate?.content?.parts) {
        for (const part of candidate.content.parts) {
          if (part.inlineData && part.inlineData.data) {
            imageUrl = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      if (!imageUrl) {
        // Fallback placeholder if image not in inlineData
        imageUrl = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
      }

      res.json({ imageUrl });
    } catch (error: any) {
      console.error('Cover art generation error:', error);
      // Return fallback image on error so user experience is smooth
      res.json({ 
        imageUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
        error: error.message 
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
