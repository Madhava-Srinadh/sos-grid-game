export const sizes = [5, 7, 10, 15];
export function fresh(n) {
  if (!sizes.includes(n)) throw Error("Invalid size");
  return {
    n,
    cells: Array(n * n).fill(""),
    scores: [0, 0],
    turn: 0,
    lines: [],
    count: 0,
    result: null,
  };
}
export function play(g, i, l) {
  const { n, turn: p } = g;
  if (!Number.isInteger(i) || g.cells[i] !== "" || !["S", "O"].includes(l))
    throw Error("Invalid move");
  const cells = g.cells.slice(),
    lines = g.lines.slice(),
    scores = g.scores.slice();
  cells[i] = l;
  // Only windows containing this newly occupied square can score.
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ]) {
    for (const offset of l === "S" ? [0, -2] : [-1]) {
      const ids = [0, 1, 2].map((k) => {
        const x = (i % n) + (offset + k) * dx,
          y = Math.floor(i / n) + (offset + k) * dy;
        return x >= 0 && x < n && y >= 0 && y < n ? y * n + x : -1;
      });
      if (ids.every((id, j) => cells[id] === "SOS"[j])) {
        lines.push([ids[0], ids[2], p]);
        scores[p]++;
      }
    }
  }
  const count = g.count + 1;
  return {
    n,
    cells,
    scores,
    lines,
    count,
    last: i,
    turn: lines.length > g.lines.length ? p : 1 - p,
    result:
      count < n * n
        ? null
        : scores[0] === scores[1]
          ? -1
          : Number(scores[1] > scores[0]),
  };
}
