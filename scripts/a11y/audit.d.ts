// Types for scripts/a11y/audit.js (a Node script), used by its tests.

export const MIN_TARGET_DP: 44;
export const ANDROID_TARGET_DP: 48;

export interface DumpNode {
  attributes: Record<string, string>;
  bounds: { left: number; top: number; right: number; bottom: number } | null;
  children: DumpNode[];
}

export interface Finding {
  rule: 'no-label' | 'small-target' | 'under-48' | 'no-state';
  node: string;
  detail?: string;
}

export function parseDump(xml: string): DumpNode;
export function spokenLabel(node: DumpNode): string;
export function audit(
  xml: string,
  options: { density: number; appPackage?: string },
): Finding[];
export function summarize(
  screens: readonly { findings: readonly Finding[] }[],
): Record<string, number>;
