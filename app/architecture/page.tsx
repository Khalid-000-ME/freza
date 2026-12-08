import { ARCH_LEGEND, ArchBlueprint, SEQ_LEGEND, SeqBlueprint } from "@/components/deck/Blueprint";

export const metadata = { title: "Architecture" };

/** The architecture and sequence diagrams, full size: what docs/architecture.png and docs/sequence.png are captured from. */
export default function Architecture() {
  return (
    <div className="fixed inset-0 z-[200] overflow-auto bg-ink text-text">
      <div className="mx-auto flex w-max flex-col gap-16 py-16">
        <section id="architecture" className="bg-ink px-16 py-12">
          <div className="flex items-center justify-between">
            <p className="font-code text-[16px] text-faint">architecture</p>
            {ARCH_LEGEND}
          </div>
          <div className="mt-12 pb-10">
            <ArchBlueprint />
          </div>
        </section>
        <section id="sequence" className="bg-ink px-16 py-12">
          <h2 className="text-[48px] font-medium leading-[1.04] tracking-[-0.035em]">Freeze, book, settle: who signs, what moves.</h2>
          <div className="mt-10">
            <SeqBlueprint />
          </div>
          <div className="mt-4 flex items-center justify-between">
            {SEQ_LEGEND}
            <p className="text-[18px] text-dim">The payout and the cover swap in one transaction. Settlement needs no one&apos;s permission.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
