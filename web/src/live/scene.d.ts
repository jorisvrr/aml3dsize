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
  constructor(host: HTMLElement, opts?: { base?: string; kind?: string; view?: View | null; onProgress?: (p: number) => void });
  app: LiveApp;
  canvas: HTMLCanvasElement;
  load(): Promise<LiveApp>;
  setSize(size: string): void;
  setFit(next: { h?: number | null; build?: string; size?: string }): Promise<boolean>;
  fitNote(): string;
  setProduct(p: { id: string; garment: string; look: string; prints?: unknown[] }, fit?: { h: number | null; build: string; size: string } | null): Promise<boolean>;
}
