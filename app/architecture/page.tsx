import { ARCH_H, ARCH_W, ArchitectureDiagram } from "@/components/ArchitectureDiagram";

export const metadata = { title: "Architecture" };

/** The architecture diagram alone, full screen: what docs/architecture.png is captured from. */
export default function Architecture() {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-auto bg-ink">
      <div id="architecture" style={{ width: ARCH_W, height: ARCH_H }}>
        <ArchitectureDiagram />
      </div>
    </div>
  );
}
