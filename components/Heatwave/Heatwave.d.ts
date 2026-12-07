/**
 * Types for the react-bits Heatwave component (Heatwave.jsx, added verbatim
 * from the @react-bits registry). WebGL2 shader background; all props optional.
 */
import type { HTMLAttributes } from "react";

export type HeatwaveProps = HTMLAttributes<HTMLDivElement> & {
  colors?: string[];
  backgroundColor?: string;
  source?: "bottom" | "top" | "left" | "right" | "center";
  tilt?: number;
  spacing?: number;
  spread?: number;
  stretch?: number;
  sharpness?: number;
  heat?: number;
  fill?: number;
  haze?: number;
  shimmer?: number;
  speed?: number;
  grain?: number;
  fade?: number;
  opacity?: number;
  intro?: boolean;
  mouseInteraction?: boolean;
  mouseStrength?: number;
  clickWave?: boolean;
  paused?: boolean;
  dpr?: number;
  className?: string;
};

declare const Heatwave: (props: HeatwaveProps) => JSX.Element;
export default Heatwave;
