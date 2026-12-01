export function sha256Hex(input: string | Buffer): string;
export function rawPayloadBytes(raw: unknown): string;
export function canonicalPayload(a: {
  assetId: string;
  price: number;
  publishTime: number;
  query: Record<string, string | number>;
  evidence: string;
}): string;

export function b58encode(bytes: Uint8Array): string;

export function verifyAttestationSignature(a: {
  assetId: string;
  price: number;
  publishTime: number;
  query: Record<string, string | number>;
  evidence: string;
  signature: string;
  attestor: string;
}): { ok: true } | { ok: false; reason: string };
