import { Router, type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { fetchExplorePlacesServer } from '../explorePlaces.ts';
import { getFallbackSuggestions } from '../../lib/suggestions/fallback.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/security.ts';
import type { ExploreCategory, StopSuggestion, TravelMode } from '../../types/trip.ts';

const ALLOWED_EXPLORE_CATEGORIES = new Set<ExploreCategory>([
  'attractions',
  'food',
  'cafes',
  'stays',
]);

// Server-side Gemini client (strictly optional; falls back gracefully when absent)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function createExploreRouter(): Router {
  const router = Router();
  const exploreLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
    keyPrefix: 'explore',
    message: 'Explore request limit reached. Please wait a minute and try again.',
  });

  const suggestionsLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    keyPrefix: 'suggestions',
    message: 'Travel suggestions rate limit reached. Please try again in a minute.',
  });

  // Google Maps Places API (New) lazy per-category proxy
  router.get('/api/explore/places', exploreLimiter, async (req: Request, res: Response) => {
    const stopName = String(req.query.stopName ?? '').trim();
    const rawCat = String(req.query.category ?? 'attractions')
      .trim()
      .toLowerCase() as ExploreCategory;
    const category: ExploreCategory = ALLOWED_EXPLORE_CATEGORIES.has(rawCat)
      ? rawCat
      : 'attractions';
    const wider = String(req.query.wider ?? '') === 'true';

    if (!stopName) {
      return res.status(400).json({ error: 'stopName query parameter is required' });
    }

    const rawLat =
      req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const rawLng =
      req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const lat =
      rawLat !== null && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
    const lng =
      rawLng !== null && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : null;

    try {
      const result = await fetchExplorePlacesServer({
        stopName,
        category,
        lat,
        lng,
        wider,
      });
      if (result.quotaExceeded) {
        return res.status(429).json(result);
      }
      return res.json(result);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // Stop Suggestions (Gemini with 5s timeout + deterministic fallback)
  router.post('/api/suggestions', suggestionsLimiter, async (req: Request, res: Response) => {
    const stopName = String(req.body?.stopName ?? '').trim();
    const nextStopName = req.body?.nextStopName ? String(req.body.nextStopName).trim() : undefined;
    const travelMode = req.body?.travelMode as TravelMode | undefined;

    if (!stopName) {
      return res.status(400).json({ error: 'stopName is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    }

    try {
      const prompt = [
        `Provide practical group-travel recommendations for "${stopName}".`,
        nextStopName
          ? `The group travels next to "${nextStopName}" by ${travelMode || 'car'}. Include a brief estimated travel time note.`
          : '',
        'Return concise, specific places to visit (3-4 items), local food must-tries (3 items), and one practical group travel tip.',
      ]
        .filter(Boolean)
        .join(' ');

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 5000)
      );

      const genPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              placesToVisit: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              localFood: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              travelTip: {
                type: Type.STRING,
              },
              estimatedTravelTime: {
                type: Type.STRING,
              },
            },
            required: ['placesToVisit', 'localFood', 'travelTip'],
          },
        },
      });

      const response = await Promise.race([genPromise, timeoutPromise]);
      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as Partial<StopSuggestion>;

      if (
        Array.isArray(parsed.placesToVisit) &&
        parsed.placesToVisit.length > 0 &&
        Array.isArray(parsed.localFood) &&
        parsed.localFood.length > 0 &&
        typeof parsed.travelTip === 'string' &&
        parsed.travelTip.trim()
      ) {
        const result: StopSuggestion = {
          placesToVisit: parsed.placesToVisit.slice(0, 5),
          localFood: parsed.localFood.slice(0, 4),
          travelTip: parsed.travelTip.trim(),
          estimatedTravelTime: parsed.estimatedTravelTime?.trim() || undefined,
          source: 'gemini',
        };
        return res.json(result);
      }
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    } catch {
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    }
  });

  return router;
}
