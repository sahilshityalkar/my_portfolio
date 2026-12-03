/**
 * Myers's greedy O((N+M)D) difference algorithm ("An O(ND) Difference
 * Algorithm and Its Variations", 1986), written out with every round kept so
 * the search can be drawn. The texts are cut into tokens (lines or words);
 * A is the text before, B the text after. A point (x, y) of the edit graph
 * means x tokens of A and y tokens of B consumed. A step right deletes A[x],
 * a step down inserts B[y], and a diagonal, free, keeps a token both share.
 * Round d finds, on every diagonal k = x - y it can reach, the furthest point
 * a path with d edits gets to; the first round to reach (N, M) is the answer.
 */

export type Token = { text: string; pre: string };

export type Mode = "line" | "word";

/** Lines, or words and punctuation marks; a word keeps the whitespace before it, so the text can be put back together. */
export function tokenize(s: string, mode: Mode, limit: number): { tokens: Token[]; cut: boolean } {
  let tokens: Token[];
  if (mode === "line") {
    const lines = s.replace(/\r\n?/g, "\n").split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    tokens = lines.map((text) => ({ text, pre: "" }));
  } else {
    tokens = [];
    const re = /(\s*)([\p{L}\p{N}_'’]+|[^\s\p{L}\p{N}_'’])/gu;
    for (let m = re.exec(s); m; m = re.exec(s)) tokens.push({ text: m[2]!, pre: m[1]! });
  }
  return { tokens: tokens.slice(0, limit), cut: tokens.length > limit };
}

/** One move of one round: from a point of the last round, one edit (right or down), then a snake of free diagonals. */
export type Segment = { k: number; fromX: number; fromY: number; midX: number; midY: number; x: number; y: number };

export type Op = { t: "=" | "-" | "+"; a: number; b: number }; // a, b: index into A and B (0-based); the unused one is the position

export type Diff = {
  rounds: Segment[][]; // rounds[d]: the furthest point on each diagonal after d edits
  path: [number, number][]; // the shortest edit path, corner to corner
  ops: Op[];
  D: number;
  visited: number; // graph points the search touched, endpoints and snake steps
};

export function myers(A: string[], B: string[]): Diff {
  const N = A.length;
  const M = B.length;
  const rounds: Segment[][] = [];
  let prev: Int32Array | null = null;
  let visited = 0;
  let found: Segment | null = null;
  for (let d = 0; d <= N + M && !found; d++) {
    const cur = new Int32Array(2 * d + 1).fill(-1);
    const segs: Segment[] = [];
    for (let k = -d; k <= d; k += 2) {
      if (k < -M || k > N) continue; // this diagonal never meets the grid
      let fromX = 0;
      let fromY = 0;
      let x = 0;
      if (d > 0) {
        const p = prev!;
        const at = (kk: number) => (kk >= -(d - 1) && kk <= d - 1 ? p[kk + d - 1]! : -1);
        // down from diagonal k + 1 (an insertion) or right from k - 1 (a deletion), whichever reaches further and stays on the grid
        const downX = at(k + 1);
        const down = downX >= 0 && downX - k <= M ? downX : -1;
        const rightX = at(k - 1);
        const right = rightX >= 0 && rightX + 1 <= N ? rightX + 1 : -1;
        if (down < 0 && right < 0) continue;
        if (down >= right) {
          fromX = downX;
          fromY = downX - (k + 1);
          x = down;
        } else {
          fromX = rightX;
          fromY = rightX - (k - 1);
          x = right;
        }
      }
      let y = x - k;
      const midX = x;
      const midY = y;
      visited++;
      while (x < N && y < M && A[x] === B[y]) {
        x++;
        y++;
        visited++;
      }
      cur[k + d] = x;
      const seg = { k, fromX, fromY, midX, midY, x, y };
      segs.push(seg);
      if (x === N && y === M) found = seg;
    }
    rounds.push(segs);
    prev = cur;
  }

  // walk back from the corner, round by round
  const D = rounds.length - 1;
  const path: [number, number][] = [];
  const ops: Op[] = [];
  let seg = found!;
  for (let d = D; d >= 0; d--) {
    for (let x = seg.x, y = seg.y; x > seg.midX; x--, y--) {
      path.push([x, y]);
      ops.push({ t: "=", a: x - 1, b: y - 1 });
    }
    path.push([seg.midX, seg.midY]);
    if (d === 0) break;
    if (seg.midX > seg.fromX) ops.push({ t: "-", a: seg.fromX, b: seg.fromY });
    else ops.push({ t: "+", a: seg.fromX, b: seg.fromY });
    const k = seg.fromX - seg.fromY;
    seg = rounds[d - 1]!.find((s) => s.k === k)!;
  }
  path.reverse();
  ops.reverse();
  return { rounds, path, ops, D, visited };
}

/** Within each run of changes, deletions before insertions, the way a unified diff reads. */
export function grouped(ops: Op[]): Op[] {
  const out: Op[] = [];
  let del: Op[] = [];
  let ins: Op[] = [];
  const flush = () => {
    out.push(...del, ...ins);
    del = [];
    ins = [];
  };
  for (const op of ops) {
    if (op.t === "=") {
      flush();
      out.push(op);
    } else (op.t === "-" ? del : ins).push(op);
  }
  flush();
  return out;
}

/** Myers's own notation: "xD" deletes item x of A; "xI" inserts items of B after item x of A (counting from 1). */
export type ScriptLine = { code: string; kind: "D" | "I"; tokens: string[]; at: number[] }; // at: indices into A (D) or B (I)
export function editScript(ops: Op[], A: string[], B: string[]): ScriptLine[] {
  const out: ScriptLine[] = [];
  for (const op of ops) {
    if (op.t === "-") out.push({ code: `${op.a + 1}D`, kind: "D", tokens: [A[op.a]!], at: [op.a] });
    else if (op.t === "+") {
      const last = out[out.length - 1];
      const code = `${op.a}I`;
      if (last && last.kind === "I" && last.code === code) {
        last.tokens.push(B[op.b]!);
        last.at.push(op.b);
      } else out.push({ code, kind: "I", tokens: [B[op.b]!], at: [op.b] });
    }
  }
  return out;
}
