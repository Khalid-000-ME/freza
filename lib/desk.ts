/**
 * The desk's cut when it buys a freeze back at booking. It pays for the risk
 * the desk takes on: the fare can fall back before settlement, and then the
 * cover it bought is worth nothing.
 *
 * Measured, not guessed: scripts/measure-desk-margin.cjs replays every hold on
 * the saved fare histories and books it on each day it was in the money. Fares
 * often fall back after such a day, and the desk only breaks even at a 30%
 * margin across both routes (JFK→LAX 40%, MAA→SIN 15%). Re-run it as more
 * history is saved.
 */
export const DESK_MARGIN = 0.3;

/** What the desk pays now for cover worth `value` at today's fare. */
export const cashoutFor = (value: number) => Math.floor(value * (1 - DESK_MARGIN) * 100) / 100;
