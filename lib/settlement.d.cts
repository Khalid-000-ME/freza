export declare const SETTLEMENT_WINDOW_SECS: number;
export declare const REFUND_AFTER_SECS: number;
export type Reading = { publishTime: number; price: number; [k: string]: unknown };
export type Action =
  | { action: "wait" | "attest" | "done"; reason?: string }
  | { action: "settle"; reading: Reading }
  | { action: "refund"; reason: string };
export declare function validReading(
  product: { expiryTs: number },
  readings: Reading[],
  windowSecs?: number,
): Reading | null;
export declare function settlementAction(
  product: { expiryTs: number; status?: string },
  readings: Reading[],
  nowSecs: number,
  opts?: { windowSecs?: number; refundAfterSecs?: number },
): Action;
export declare function netPaid(deltas: number[]): number;
