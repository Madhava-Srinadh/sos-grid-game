import { test } from "node:test";
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { start } from "./server.js";
import { fresh, play } from "./game.js";
for (const d of [1, 5, 4, 6])
  test("axis " + d, () => {
    const g = play(play(play(fresh(5), 12 - d, "S"), 12, "O"), 12 + d, "S");
    assert.deepEqual(g.scores, [1, 0]);
    assert.equal(g.turn, 0);
    assert.throws(() => play(g, 12, "O"));
    assert.equal(play(g, 0, "O").lines.length, 1);
  });
test("four crossing lines and edge wrap prevention", () => {
  let g = fresh(5);
  for (const i of [6, 7, 8, 11, 13, 16, 17, 18]) g = play(g, i, "S");
  assert.deepEqual(play(g, 12, "O").scores, [4, 0]);
  assert.equal(
    play(play(play(fresh(5), 4, "S"), 5, "O"), 6, "S").lines.length,
    0,
  );
});
test("winner, draw and shared endpoint", () => {
  for (const [row, result] of [
    ["SOSOS", -1],["SOSOO",0],
    ["OOOOO", -1],
  ]) {
    let g = fresh(5);
    for (let i = 0; i < 25; i++) g = play(g, i, row[i] || "O");
    assert.equal(g.result, result);
    assert.equal(g.lines.length, row==="SOSOS"?2:result===0?1:0);
  }
});
test("room lifecycle over WebSockets", async (t) => {
  const server = start(":memory:");
  await new Promise((resolve) => server.http.listen(0, resolve));
  const clients = ["A", "B", "C"].map(() =>
    io("http://127.0.0.1:" + server.http.address().port, {
      transports: ["websocket"],
    }),
  );
  t.after(() => {
    clients.forEach((c) => c.close());
    server.io.close();
  });
  const act = (i, type, data = {}) =>
    clients[i]
      .timeout(2000)
      .emitWithAck("action", { type, name: "P", ...data });
  const { code, token } = await act(0, "create", { size: 5 });
  assert.equal(code.length, 6);
  assert.ok((await act(1, "join", { code: "!" })).error);
  assert.equal((await act(1, "join", { code })).code, code);
  assert.match((await act(2, "join", { code })).error, /full/);
  const move = { code, revision: 0, index: 0, letter: "S" };
  for (const i of [1, 2]) assert.ok((await act(i, "move", move)).error);
  assert.ok((await act(0, "move", { ...move, index: -1 })).error);
  const replies = await Promise.all([
    act(0, "move", move),
    act(0, "move", move),
  ]);
  assert.equal(replies.filter((x) => x.error).length, 1);
  clients[0].close();
  assert.ok((await act(2, "resume", { code, token: "fake" })).error);
  const next = () =>
    new Promise((resolve) => clients[2].once("state", resolve));
  let snapshot = next();
  await act(2, "resume", { code, token });
  assert.equal((await snapshot).game.count, 1);
  snapshot=next();
  await act(1, "restart", { revision: 1 });
  assert.deepEqual((await snapshot).votes,[1]);
  snapshot=next();
  await act(1, "restart", { revision: 1 });
  assert.deepEqual((await snapshot).votes,[1]);
  snapshot = next();
  await act(2, "restart", { revision: 1 });
  assert.equal((await snapshot).game.count, 0);
});
test("expired rooms", async (t) => {
  const s = start(":memory:", -1);
  await new Promise((resolve) => s.http.listen(0, resolve));
  const a = io("http://127.0.0.1:" + s.http.address().port);
  t.after(() => {
    a.close();
    s.io.close();
  });
  const { code } = await a.emitWithAck("action", {
    type: "create",
    name: "A",
    size: 5,
  });
  s.sweep();
  assert.match(
    (await a.emitWithAck("action", { type: "join", name: "B", code })).error,
    /expired/,
  );
});
