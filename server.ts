import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_LANGUAGES = new Set(['English', 'Hindi', 'Marathi']);
const ALLOWED_DIAGRAM_TYPES = new Set([
  'inclined_plane',
  'projectile',
  'simple_pendulum',
  'unsupported',
  'ambiguous',
]);
const ALLOWED_SOURCES = new Set(['read_from_diagram', 'missing', 'unclear']);

const DEFAULT_INCLINED_RUBRIC = [
  'Gravity has a component parallel to the slope (mg sin θ).',
  'Normal force depends on cos(θ) (N = mg cos θ).',
  'Sliding depends on whether the parallel gravity component overcomes friction.',
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Number(num.toFixed(4))));
}

function sanitizeSource(value: unknown): 'read_from_diagram' | 'missing' | 'unclear' {
  if (typeof value === 'string' && ALLOWED_SOURCES.has(value)) {
    return value as 'read_from_diagram' | 'missing' | 'unclear';
  }
  return 'missing';
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'Could not complete Gemini analysis. Please try again.',
  };
}

const EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    diagram_type: {
      type: 'string',
      enum: ['inclined_plane', 'projectile', 'simple_pendulum', 'unsupported', 'ambiguous'],
    },
    confidence: { type: 'number' },
    parameters: {
      type: 'object',
      properties: {
        angle_degrees: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        mass_kg: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        friction_coefficient: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        initial_velocity_mps: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        length_m: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        height_m: { anyOf: [{ type: 'number' }, { type: 'null' }] },
        gravity_mps2: { anyOf: [{ type: 'number' }, { type: 'null' }] },
      },
      required: [
        'angle_degrees',
        'mass_kg',
        'friction_coefficient',
        'initial_velocity_mps',
        'length_m',
        'height_m',
        'gravity_mps2',
      ],
    },
    field_sources: {
      type: 'object',
      properties: {
        angle_degrees: { type: 'string', enum: ['read_from_diagram', 'missing', 'unclear'] },
        mass_kg: { type: 'string', enum: ['read_from_diagram', 'missing', 'unclear'] },
        friction_coefficient: { type: 'string', enum: ['read_from_diagram', 'missing', 'unclear'] },
      },
      required: ['angle_degrees', 'mass_kg', 'friction_coefficient'],
    },
    unclear_fields: {
      type: 'array',
      items: { type: 'string' },
    },
    confirmation_note: { type: 'string' },
    explanation: { type: 'string' },
    rubric_principles: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'diagram_type',
    'confidence',
    'parameters',
    'field_sources',
    'unclear_fields',
    'confirmation_note',
    'explanation',
    'rubric_principles',
  ],
};

const TEACH_BACK_SCHEMA = {
  type: 'object',
  properties: {
    correct_point: { type: 'string' },
    misconception: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    rubric_coverage: { type: 'integer' },
    principles_met: {
      type: 'array',
      items: { type: 'string' },
    },
    follow_up_question: { type: 'string' },
    feedback: { type: 'string' },
  },
  required: [
    'correct_point',
    'misconception',
    'rubric_coverage',
    'principles_met',
    'follow_up_question',
    'feedback',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/extract', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const language =
      typeof body.language === 'string' && ALLOWED_LANGUAGES.has(body.language)
        ? body.language
        : 'English';

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPEG, or WebP.' });
      return;
    }

    const base64Data = rawImage.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    if (!base64Data || base64Data.length > 6_000_000) {
      res.status(400).json({ error: 'Image is empty or exceeds the 4.5 MB upload limit.' });
      return;
    }

    const extractionPrompt = `You are reading a student's hand-drawn physics diagram.

Identify the diagram type. Extract only values explicitly written or clearly labelled. Never invent a value: use null if it is missing or unreadable.

Supported diagram types are inclined_plane, projectile and simple_pendulum.
If the diagram is another type, return unsupported. If it could reasonably be more than one supported type, return ambiguous.

Return JSON only matching the supplied schema. Include confidence (0.0 to 1.0), field_sources for angle_degrees, mass_kg, and friction_coefficient (read_from_diagram | missing | unclear), unclear_fields, one short confirmation_note telling the student what to confirm, a short explanation, and 3 rubric_principles. Write confirmation_note, explanation, and rubric_principles in the requested language: ${language}.`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: extractionPrompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACT_SCHEMA,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({ error: 'Empty response received from Gemini vision extraction.' });
        return;
      }

      const parsed = JSON.parse(outputText) as Record<string, unknown>;
      const rawParams = (parsed.parameters as Record<string, unknown>) ?? {};
      const rawSources = (parsed.field_sources as Record<string, unknown>) ?? {};

      const diagramType =
        typeof parsed.diagram_type === 'string' && ALLOWED_DIAGRAM_TYPES.has(parsed.diagram_type)
          ? parsed.diagram_type
          : 'unsupported';

      const angleDegrees = sanitizeNumber(rawParams.angle_degrees, 1, 89);
      const massKg = sanitizeNumber(rawParams.mass_kg, 0.1, 500);
      const frictionCoeff = sanitizeNumber(rawParams.friction_coefficient, 0, 2);
      const gravityMps2 = sanitizeNumber(rawParams.gravity_mps2, 0.5, 50) ?? 9.81;

      const angleSource =
        angleDegrees === null
          ? sanitizeSource(rawSources.angle_degrees) === 'unclear'
            ? 'unclear'
            : 'missing'
          : sanitizeSource(rawSources.angle_degrees);

      const massSource =
        massKg === null
          ? sanitizeSource(rawSources.mass_kg) === 'unclear'
            ? 'unclear'
            : 'missing'
          : sanitizeSource(rawSources.mass_kg);

      const frictionSource =
        frictionCoeff === null
          ? sanitizeSource(rawSources.friction_coefficient) === 'unclear'
            ? 'unclear'
            : 'missing'
          : sanitizeSource(rawSources.friction_coefficient);

      const unclearFields = Array.isArray(parsed.unclear_fields)
        ? parsed.unclear_fields.filter((f): f is string => typeof f === 'string').slice(0, 10)
        : [];

      const rubricPrinciples = Array.isArray(parsed.rubric_principles)
        ? parsed.rubric_principles.filter((p): p is string => typeof p === 'string').slice(0, 3)
        : [];

      res.json({
        diagram_type: diagramType,
        confidence: sanitizeNumber(parsed.confidence, 0, 1) ?? 0.5,
        parameters: {
          angle_degrees: angleDegrees,
          mass_kg: massKg,
          friction_coefficient: frictionCoeff,
          initial_velocity_mps: sanitizeNumber(rawParams.initial_velocity_mps, 0, 500),
          length_m: sanitizeNumber(rawParams.length_m, 0.05, 100),
          height_m: sanitizeNumber(rawParams.height_m, 0, 500),
          gravity_mps2: gravityMps2,
        },
        field_sources: {
          angle_degrees: angleSource,
          mass_kg: massSource,
          friction_coefficient: frictionSource,
        },
        unclear_fields: unclearFields,
        confirmation_note:
          typeof parsed.confirmation_note === 'string' && parsed.confirmation_note.trim()
            ? parsed.confirmation_note.trim()
            : 'Please verify the highlighted parameters before starting the simulation.',
        explanation:
          typeof parsed.explanation === 'string' ? parsed.explanation.trim() : '',
        rubric_principles:
          rubricPrinciples.length === 3 ? rubricPrinciples : DEFAULT_INCLINED_RUBRIC,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/teach-back', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const studentExplanation =
      typeof body.studentExplanation === 'string' ? body.studentExplanation.trim() : '';
    const language =
      typeof body.language === 'string' && ALLOWED_LANGUAGES.has(body.language)
        ? body.language
        : 'English';

    if (studentExplanation.length < 3 || studentExplanation.length > 2000) {
      res.status(400).json({
        error: 'Please write at least a short sentence (up to 2000 characters) explaining your reasoning.',
      });
      return;
    }

    const confirmedParamsJson = JSON.stringify(body.confirmedParameters ?? {});
    const simulationOutcomeJson = JSON.stringify(body.simulationOutcome ?? {});
    const rubricPrinciples = Array.isArray(body.rubricPrinciples)
      ? body.rubricPrinciples.filter((p): p is string => typeof p === 'string').slice(0, 3)
      : DEFAULT_INCLINED_RUBRIC;

    const teachBackPrompt = `You are checking a student's understanding of a physics simulation.

Confirmed parameters:
${confirmedParamsJson}

Simulation outcome:
${simulationOutcomeJson}

Rubric principles:
${JSON.stringify(rubricPrinciples.length > 0 ? rubricPrinciples : DEFAULT_INCLINED_RUBRIC)}

Student explanation:
${studentExplanation}

Reply in ${language}.

Return JSON only with:
- correct_point: one thing the student got right
- misconception: the single biggest misconception, or null
- rubric_coverage: integer from 0 to 3
- principles_met: array of rubric principles demonstrated
- follow_up_question: one question that helps the student fix the idea
- feedback: two or three encouraging sentences

Do not grade accent, grammar or fluency. If the explanation is too unclear to judge, say so instead of marking it wrong. Do not simply give the full answer.`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: teachBackPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: TEACH_BACK_SCHEMA,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({ error: 'Empty response received from Gemini understanding check.' });
        return;
      }

      const parsed = JSON.parse(outputText) as Record<string, unknown>;
      const rawCoverage = Number(parsed.rubric_coverage);
      const rubricCoverage = Number.isFinite(rawCoverage)
        ? Math.min(3, Math.max(0, Math.round(rawCoverage)))
        : 0;

      const rawMisconception = parsed.misconception;
      const misconception =
        typeof rawMisconception === 'string' &&
        rawMisconception.trim() !== '' &&
        rawMisconception.trim().toLowerCase() !== 'null' &&
        rawMisconception.trim().toLowerCase() !== 'none'
          ? rawMisconception.trim()
          : null;

      res.json({
        correct_point:
          typeof parsed.correct_point === 'string' && parsed.correct_point.trim()
            ? parsed.correct_point.trim()
            : 'You shared your observation of the inclined plane.',
        misconception,
        rubric_coverage: rubricCoverage,
        principles_met: Array.isArray(parsed.principles_met)
          ? parsed.principles_met.filter((p): p is string => typeof p === 'string').slice(0, 3)
          : [],
        follow_up_question:
          typeof parsed.follow_up_question === 'string' && parsed.follow_up_question.trim()
            ? parsed.follow_up_question.trim()
            : 'How does changing the slope angle change the force pulling the block down?',
        feedback:
          typeof parsed.feedback === 'string' && parsed.feedback.trim()
            ? parsed.feedback.trim()
            : 'Keep testing how angle and friction interact on the ramp.',
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KalaKriti server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
