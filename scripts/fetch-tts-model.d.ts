// Types for scripts/fetch-tts-model.js (a Node script), used by its tests.

export interface Download {
  url: string;
  sha256: string;
}

export type Library = Download & { name: string; dest: string };
/** The default sherpa-onnx AAR. */
export const LIBRARY: Library;
/** A pinned sherpa-onnx AAR by version; throws on an unpinned one. */
export function library(version: string): Library;
/** By model id; `keep` lists the archive entries the app uses. */
export const MODELS: Record<string, Download & { keep: string[] }>;
/** The model ids asked for (comma list), all by default; throws on an unknown id. */
export function selectModels(list: string | undefined): string[];
export const CACHE_DIR: string;
/** Of espeak-ng-data's files, those shipped: every one but the non-English `*_dict`. */
export function keepsEspeakFile(file: string): boolean;
