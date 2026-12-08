// Types for the JavaScript live-scene modules (three.js, ported from aml-hoodie-render/live/web).
export interface LiveApp {
  input?: { cancel?: () => void };
  ready: boolean;
  fps: number;
  frameMs: number[];
  [k: string]: unknown;
}
export declare function detectQuality(): { name: string; cloth: boolean; [k: string]: unknown };
export type View = { yaw: number; pitch: number; dist: number; target: [number, number, number] };
export declare class LiveScene {
  setView(v: View): void;
  reset(v?: View | null): void;
  resetCamera(v?: View | null): void;
  constructor(host: HTMLElement, opts?: { base?: string; kind?: string; view?: View | null; onProgress?: (p: number) => void });
  app: LiveApp;
  canvas: HTMLCanvasElement;
  paused?: boolean;
  lost?: boolean;
  trimGpu(): { textures: number; geometries: number } | null;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  load(): Promise<LiveApp>;
  setSize(size: string): void;
  setFit(next: { h?: number | null; build?: string; size?: string }): Promise<boolean>;
  fitNote(): string;
  setProduct(p: { id: string; garment: string; look: string; prints?: unknown[] }, fit?: { h: number | null; build: string; size: string } | null): Promise<boolean>;
  setBottom(kind: string | null, fit: { h: number | null; build: string; size: string }): Promise<boolean>;
  bottomNote(kind: string, fit: { h: number | null; build: string; size: string }): string;
  bottomWorn(kind: string): { h: number | null; build: string | null; size: string } | null;
  bottomHas(kind: string, fit: { h: number | null; build: string; size: string }): boolean;
}
