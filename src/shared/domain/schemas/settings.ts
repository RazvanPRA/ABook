import { z } from 'zod';

/** Speech rate bounds (player speed steps 0.75–2.0, PROMPT §6). */
export const RATE_RANGE = { min: 0.75, max: 2 } as const;
/** The speeds the player and Settings offer (PROMPT §6). */
export const RATES = [0.75, 0.9, 1, 1.25, 1.5, 2] as const;
/** Pitch bounds accepted by the system TTS engines on both platforms. */
export const PITCH_RANGE = { min: 0.5, max: 2 } as const;
export const FONT_SCALES = [0, 1, 2] as const;
/** The name of each text size, for i18n keys and chip values (`settings.fontScale.*`). */
export const FONT_SCALE_NAMES = {
  0: 'small',
  1: 'medium',
  2: 'large',
} as const;

/** Limits for Kokoro's generated audio of all books (M7 decision 11), in MB. */
export const AUDIO_CAPS_MB = [512, 1024, 2048, 4096] as const;

/** Chapters on disk before a kept book is "Gata de ascultat" (M9 decision 10). */
export const READY_CHAPTERS = [1, 2, 3, 5] as const;

/** `abk:settings`. */
export const settingsSchema = z.object({
  voiceId: z.string().min(1).nullable(),
  defaultRate: z.number().min(RATE_RANGE.min).max(RATE_RANGE.max),
  pitch: z.number().min(PITCH_RANGE.min).max(PITCH_RANGE.max),
  highlightSentence: z.boolean(),
  skipHeadersFooters: z.boolean(),
  backgroundPlayback: z.boolean(),
  fontScale: z.literal(FONT_SCALES),
  audioCapMb: z.literal(AUDIO_CAPS_MB),
  readyChapters: z.literal(READY_CHAPTERS),
});

export type Settings = z.infer<typeof settingsSchema>;
export type FontScale = Settings['fontScale'];
export type AudioCapMb = Settings['audioCapMb'];
export type ReadyChapters = Settings['readyChapters'];

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  voiceId: null,
  defaultRate: 1,
  pitch: 1,
  highlightSentence: true,
  skipHeadersFooters: true,
  backgroundPlayback: true,
  fontScale: 1,
  audioCapMb: 1024,
  readyChapters: 2,
});
