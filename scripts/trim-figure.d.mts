export const TRIM_VERSION: number;
export function trimFigure(buf: Buffer | Uint8Array, opt?: { gap?: number }): { glb: Buffer; info: { loosePoints: number; baseTriangles: number; baseTop: number; triangles: number } } | null;
export function trimmed(buf: Buffer | Uint8Array): boolean;
export function markTrimmed(buf: Buffer): Buffer;
