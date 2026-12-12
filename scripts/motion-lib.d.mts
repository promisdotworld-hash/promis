export interface LibClip { name: string; fps: number; n: number; source?: string; fit?: number; rest: { up: number[]; fwd: number[]; hipH: number; R: Record<string, number[]>; dirs: Record<string, number[]>; hips: number[] }; q: Record<string, number[]>; hips: number[] }
export const JOINTS: string[];
export function fromGlb(buf: Uint8Array, names?: Record<string, string | null>, fps?: number): LibClip[];
export function fromHunyuan(m: unknown, name: string, fps?: number): LibClip;
export function bake(buf: Uint8Array, clips: LibClip[], opt?: { keep?: string[] }): Buffer;
export function packLib(clips: LibClip[]): unknown[];
export function unpackLib(packed: unknown[]): LibClip[];
export function resample(c: LibClip, fps: number): LibClip;
export const isLoop: (name: string) => boolean;
