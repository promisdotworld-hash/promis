export interface RigInfo { kind: string; bones: number; clips: string[]; verts: number; cut?: number; arms?: { l: boolean; r: boolean }; stiff?: boolean; robe?: boolean; armAt?: number[]; turned?: number; forcedArms?: Record<string, unknown>; strain?: { worst: number; clip: string } | null }
export function rig(buf: Buffer | Uint8Array, kind: "biped" | "wing" | "blob" | "crawler", opt?: Record<string, unknown>): { glb: Buffer; info: RigInfo };
export function readGlb(buf: Buffer): { json: Record<string, unknown>; bin: Buffer };
export function writeGlb(json: unknown, bin: Buffer): Buffer;
export function reanimate(buf: Buffer | Uint8Array, opt?: { noArms?: boolean }): { glb: Buffer; clips: string[] } | null;
export const RIG_VERSION: string;
export function rerig(buf: Buffer | Uint8Array): Buffer | null;
export function unrig(buf: Buffer | Uint8Array): Buffer;
export function libraryClips(): import("./motion-lib.mjs").LibClip[];
export function readsBetter(a: RigInfo, b: RigInfo): boolean;
export function armShare(glb: Buffer | Uint8Array): number;
