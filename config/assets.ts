/**
 * Typed facade over config/assets.cjs (shared with the keeper scripts).
 */
export {
  ASSETS,
  ENABLED_ASSETS,
  getAsset,
  requireAsset,
  DEMO_TENOR_SECS,
} from "./assets.cjs";

export type { AssetConfig, AssetSource } from "./assets.cjs";
