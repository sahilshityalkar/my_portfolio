/**
 * A case's verified proof ("3 replies in under 5 s · found and fixed a silent save bug ·
 * live"): a line breaks between claims, and inside one only when the claim is
 * wider than the column (each is an inline block); the separator
 * ends the claim before it, so no line starts with a dot, and a one-word last claim stays with
 * the one before it rather than ending up alone on a line.
 */
export function ProofLine({ proof, className = "" }: { proof: string; className?: string }) {
  const claims = proof.split(" · ");
  const last = claims.at(-1);
  if (claims.length > 2 && last && !last.includes(" ")) claims.splice(-2, 2, `${claims.at(-2)}\u00a0·\u00a0${last}`);
  return (
    <p data-spec="Proof" className={`t-meta text-mark ${className}`}>
      {claims.map((claim, k) => (
        <span key={k}>
          {k ? " " : null}
          <span className="inline-block">{k < claims.length - 1 ? `${claim}\u00a0·` : claim}</span>
        </span>
      ))}
    </p>
  );
}
