/** Typed facade over config/assets.cjs (shared with the keeper scripts). */
export {
  ASSETS,
  ENABLED_ASSETS,
  getAsset,
  requireAsset,
  feedOf,
  FARE_EXPIRY_UTC_HOUR,
  fareExpiryTs,
} from "./assets.cjs";

export type { AssetConfig, AssetSource } from "./assets.cjs";
