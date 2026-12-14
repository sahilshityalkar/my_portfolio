import { DotList } from "@/components/DotList";

/**
 * A case's verified proof ("Live · 3 replies in under five seconds · risky complaints go
 * to a person"): a line breaks between claims, and inside one only when it
 * is wider than the line; no line starts or ends with a dot (see DotList).
 */
export function ProofLine({ proof, className = "" }: { proof: string; className?: string }) {
  return (
    <p data-spec="Proof" className={`t-meta normal-case text-mark ${className}`}>
      <DotList items={proof.split(" · ")} />
    </p>
  );
}
