/**
 * A Fenwick tree (binary indexed tree) over row heights. It answers the two
 * questions a virtual list asks on every scroll, both in O(log n):
 * where does row i start (sum), and which row is at offset y (find).
 * Correcting one row's height after measuring it is O(log n) too, where a
 * plain array of offsets would rewrite every row below it.
 */
export class Fenwick {
  readonly n: number;
  private t: Float64Array;
  private top = 1;

  constructor(n: number, value: number) {
    this.n = n;
    this.t = new Float64Array(n + 1);
    while (this.top * 2 <= n) this.top *= 2;
    this.fill(value);
  }

  /** Every row the same height, built in O(n). */
  fill(value: number) {
    const { t, n } = this;
    t.fill(value);
    t[0] = 0;
    for (let i = 1; i <= n; i++) {
      const j = i + (i & -i);
      if (j <= n) t[j]! += t[i]!;
    }
  }

  /** Change row i's height by d. */
  add(i: number, d: number) {
    for (let k = i + 1; k <= this.n; k += k & -k) this.t[k]! += d;
  }

  /** The total height of rows 0 to i - 1: where row i starts. */
  sum(i: number) {
    let s = 0;
    for (let k = i; k > 0; k -= k & -k) s += this.t[k]!;
    return s;
  }

  /** The row that contains offset y. */
  find(y: number) {
    let pos = 0;
    let rest = y;
    for (let step = this.top; step; step >>= 1) {
      const k = pos + step;
      if (k <= this.n && this.t[k]! <= rest) {
        pos = k;
        rest -= this.t[k]!;
      }
    }
    return Math.min(Math.max(pos, 0), this.n - 1);
  }
}
