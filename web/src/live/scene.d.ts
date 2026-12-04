// Types for the JavaScript live-scene modules (three.js, ported from aml-hoodie-render/live/web).
export interface LiveApp {
  ready: boolean;
  fps: number;
  frameMs: number[];
  [k: string]: unknown;
}
export declare function detectQuality(): { name: string; cloth: boolean; [k: string]: unknown };
export declare class LiveScene {
  constructor(host: HTMLElement, opts?: { base?: string; onProgress?: (p: number) => void });
  app: LiveApp;
  canvas: HTMLCanvasElement;
  load(): Promise<LiveApp>;
  setSize(size: string): void;
  setFit(next: { h?: number | null; build?: string; size?: string }): Promise<boolean>;
}
