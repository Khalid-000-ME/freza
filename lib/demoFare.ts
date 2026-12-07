/**
 * PROTOTYPE ONLY. Settlement is weeks away, so to show what booking looks
 * like after a fare rises, booking uses one fixed sample instead of a new
 * search: the fare at booking is the held fare plus DEMO_RISE.
 *
 * Sampled from the saved DEL→DXB results: the held fare is $230 and the next
 * real offer on that date is $276, a 20% rise. No search is spent on it.
 * Remove this file (and its two callers) when the prototype is final.
 */
export const DEMO_RISE = 0.2;

/** On-chain booking deposit, in mUSDC. The ticket itself is paid to the airline. */
export const BOOKING_DEPOSIT = 1;

export const fareAtBooking = (heldFare: number) => Math.round(heldFare * (1 + DEMO_RISE) * 100) / 100;
