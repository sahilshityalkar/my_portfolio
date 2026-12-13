import { DotList } from "@/components/DotList";

/**
 * A case's verified proof ("3 replies in under 5 s · found and fixed a silent save bug ·
 * live"): a line breaks between claims, never inside one, and no line starts
 * or ends with a dot (see DotList).
 */
export function ProofLine({ proof, className = "" }: { proof: string; className?: string }) {
  return (
    <p data-spec="Proof" className={`t-meta text-mark ${className}`}>
      <DotList items={proof.split(" · ")} />
    </p>
  );
}
