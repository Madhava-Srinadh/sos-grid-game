import express from "express";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomInt, randomBytes, createHash } from "node:crypto";
import { Server } from "socket.io";
import { fresh, play } from "./game.js";
import { pathToFileURL } from "node:url";
const hash = (t) => createHash("sha256").update(t).digest("hex");
export function start(file = "rooms.sqlite", ttl = 86400000) {
  const app = express(),
    http = createServer(app),
    io = new Server(http, { maxHttpBufferSize: 4096 }),
    db = new DatabaseSync(file);
  app.get("/health", (_, res) => res.send("ok"));
  app.use(express.static("dist"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,data TEXT,expiry INTEGER)",
  );
  const save = db.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?,?)"),
    get = db.prepare("SELECT * FROM rooms WHERE code=?"),
    del = db.prepare("DELETE FROM rooms WHERE code=?");
  const live = new Map();
  function close(c, msg) {
    del.run(c);
    live.get(c)?.forEach((s) => {
      if (s) {
        s.data = {};
        s.emit("closed", msg);
      }
    });
    live.delete(c);
  }
  function sweep() {
    for (const row of db
      .prepare("SELECT code FROM rooms WHERE expiry<=?")
      .all(Date.now()))
      close(row.code, "Room expired");
  }
  const timer = setInterval(sweep, 60000);
  http.on("close", () => {
    clearInterval(timer);
    db.close();
  });
  function publish(c, r) {
    const sockets = live.get(c);
    sockets.forEach((s, me) =>
      s?.emit("state", {
        code: c,
        me,
        names: r.names,
        game: r.game,
        revision: r.revision,
        votes: r.votes,
        online: [!!sockets[0], !!sockets[1]],
      }),
    );
  }
  io.on("connection", (s) => {
    let since = Date.now(),
      requests = 0;
    s.on("action", (a, ack) => {
      if (typeof ack !== "function") return;
      try {
        if (Date.now() - since > 10000) {
          since = Date.now();
          requests = 0;
        }
        if (++requests > 100) throw Error("Slow down");
        const { type, name, size, token } = a || {};
        let c = s.data.code || a?.code,
          r,
          key,
          me = s.data.me;
        if (type === "create") {
          if (s.data.code) throw Error("Already playing");
          do {
            c = Array.from(
              { length: 6 },
              () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
            ).join("");
          } while (get.get(c));
          r = {
            names: [],
            keys: [],
            game: fresh(size),
            revision: 0,
            votes: [],
          };
        } else {
          if (typeof c !== "string" || !/^[A-Z0-9]{6}$/.test(c))
            throw Error("Enter a six-character room code");
          const row = get.get(c);
          if (!row || row.expiry <= Date.now()) {
            if (row) close(c, "Room expired");
            throw Error("Room missing or expired");
          }
          r = JSON.parse(row.data);
        }
        let sockets = live.get(c) || [];
        if (["create", "join", "resume"].includes(type)) {
          if (s.data.code) throw Error("Already playing");
          if (type === "resume") {
            me = typeof token === "string" ? r.keys.indexOf(hash(token)) : -1;
            if (me < 0) throw Error("Invalid session");
          } else {
            if (r.names.length >= 2) throw Error("Room is full");
            if (
              typeof name !== "string" ||
              !name.trim() ||
              name.length > 20 ||
              /[\x00-\x1f]/.test(name)
            )
              throw Error("Enter a valid name");
            me = r.names.length;
            key = randomBytes(32).toString("hex");
            r.names.push(name.trim());
            r.keys.push(hash(key));
          }
          if (sockets[me]) {
            sockets[me].data = {};
            sockets[me].emit("closed", "Session opened elsewhere");
          }
          s.data = { code: c, me };
          sockets[me] = s;
          live.set(c, sockets);
        } else {
          if (sockets[me] !== s) throw Error("Unauthorized");
          if (type === "leave") {
            close(c, "Room closed");
            return ack({});
          }
          if (!sockets[0] || !sockets[1]) throw Error("Waiting for connection");
          if (a.revision !== r.revision)
            throw Error("Board changed. Try again.");
          if (type === "move") {
            if (r.game.turn !== me) throw Error("Wait for your turn");
            r.game = play(r.game, a.index, a.letter);
            r.votes = [];
            r.revision++;
          } else if (type === "restart") {
            if (!r.votes.includes(me)) r.votes.push(me);
            if (r.votes.length === 2) {
              r.game = fresh(r.game.n);
              r.votes = [];
              r.revision++;
            }
          } else throw Error("Invalid action");
        }
        save.run(c, JSON.stringify(r), Date.now() + ttl);
        ack({ code: c, token: key });
        publish(c, r);
      } catch (e) {
        ack({ error: e.code ? "Service unavailable" : e.message });
      }
    });
    s.on("disconnect", () => {
      const { code: c, me } = s.data,
        arr = live.get(c);
      if (arr?.[me] !== s) return;
      arr[me] = null;
      const row = get.get(c);
      if (row) publish(c, JSON.parse(row.data));
      if (!arr.some(Boolean)) live.delete(c);
    });
  });
  return { io, http, sweep };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  start(process.env.DB_PATH).http.listen(process.env.PORT || 3000, "0.0.0.0");
