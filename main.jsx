import React, { useEffect, useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe,
  Users,
  ArrowRight,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  CircleHelp,
  Grid2X2,
  Copy,
  Link,
  Undo2,
  RotateCcw,
  LogOut,
  Plus,
  DoorOpen,
} from "lucide-react";
import confetti from "canvas-confetti";
import "@fontsource/fredoka/700.css";
import "@fontsource/dm-sans/700.css";
import "./style.css";
import { fresh, play, sizes } from "./game";
import { socket, request, session, invite } from "./network";
let audio;
function clickSound() {
  if (localStorage.mute === "true" || !window.AudioContext) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    v = audio.createGain();
  o.connect(v).connect(audio.destination);
  o.frequency.value = 490;
  o.frequency.exponentialRampToValueAtTime(95, audio.currentTime + 0.07);
  v.gain.value = 0.08;
  v.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08);
  o.start();
  o.stop(audio.currentTime + 0.09);
}
function Logo() {
  return (
    <div className="logo" aria-label="SOS">
      <i>S</i>
      <i>O</i>
      <i>S</i>
      <svg viewBox="0 0 440 170" aria-hidden="true">
        <path
          d="M20 23l6 17 17 6-17 5-6 18-5-18-14-5 14-6zM408 107l7 20 20 7-20 6-7 21-6-21-20-6 20-7z"
          fill="#ffce48"
        />
        <path
          d="M379 25l9-20m5 29 23-15m-14 30 21-3M40 127l-22 11m33 0-13 21"
          fill="none"
        />
      </svg>
    </div>
  );
}
function Board({ g, move, locked }) {
  const n = g.n;
  return (
    <div className="board" style={{ "--n": n }}>
      {g.cells.map((l, i) => (
        <button
          key={i}
          aria-label={"Cell " + (i + 1) + " " + l}
          className={i === g.last ? "last" : ""}
          disabled={locked || !!l}
          onClick={() => move(i)}
        >
          {l && <span>{l}</span>}
        </button>
      ))}
      <svg viewBox={"0 0 " + n + " " + n}>
        {g.lines.map(([a, b, p], j) => (
          <line
            key={j}
            className={"p" + p}
            x1={(a % n) + 0.5}
            y1={Math.floor(a / n) + 0.5}
            x2={(b % n) + 0.5}
            y2={Math.floor(b / n) + 0.5}
          />
        ))}
      </svg>
    </div>
  );
}
function App() {
  const [screen, set] = state(invite ? "join" : "home"),
    [dark, theme] = state(localStorage.dark === "true"),
    [mute, sound] = state(localStorage.mute === "true"),
    [help, show] = state(false);
  const [size, resize] = state(7),
    [names, rename] = state(["", ""]),
    [code, edit] = state(invite || ""),
    [letter, pick] = state("S"),
    [past, historyOf] = state([]),
    [room, sync] = state(null),
    [connected, status] = state(false),
    [msg, tell] = state(""),
    [busy, wait] = state(false);
  const g = room?.game || past.at(-1),
    players =
      room?.names || names.map((v, i) => v.trim() || "Player " + (i + 1)),
    done = g && g.result !== null;
  function go(page) {
    tell("");
    set(page);
  }
  function home() {
    delete sessionStorage.matchSOS;
    history.replaceState(null, "", "/");
    sync(null);
    historyOf([]);
    go("home");
    wait(false);
  }
  async function send(a) {
    if (!socket.connected) return tell("Connecting… Please try again shortly.");
    wait(true);
    tell("");
    try {
      await request(a);
    } catch (e) {
      if (a.type === "resume" && !e.message.includes("timed out")) home();
      tell(e.message);
      if (e.message.includes("timed out")) socket.disconnect().connect();
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    function connect() {
      status(true);
      tell("");
      const saved = session();
      if (saved && (!invite || invite === saved.code || !location.search))
        send({ ...saved, type: "resume" });
    }
    socket
      .on("connect", connect)
      .on("disconnect", () => status(false))
      .on("state", (r) => {
        sync(r);
        go("game");
        history.replaceState(null, "", "/");
      })
      .on("closed", (m) => {
        home();
        tell(m);
      });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);
  useEffect(() => {
    if (done && g.result !== -1)
      confetti({
        particleCount: 130,
        spread: 100,
        disableForReducedMotion: true,
      });
  }, [done]);
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      tell("Copied!");
    } catch {
      prompt("Copy this value", value);
    }
  }
  function submit(e) {
    e.preventDefault();
    if (screen === "local") {
      historyOf([fresh(size)]);
      go("game");
    } else
      send({ type: screen, name: names[0].trim() || "Player", size, code });
  }
  const online = screen === "online",
    local = screen === "local",
    joining = screen === "join",
    ready = !room || (connected && room.online.every(Boolean));
  const action = (Icon, title, hint, next, color) => (
    <button className={"choice " + color} onClick={() => go(next)}>
      <Icon size={30} />
      <div>
        {title}
        <small>{hint}</small>
      </div>
      <ArrowRight />
    </button>
  );
  const vote = room?.votes.includes(room.me);
  return (
    <div className={dark ? "app dark" : "app"} onClickCapture={clickSound}>
      <header>
        <strong>
          <Grid2X2 /> SOS Grid
        </strong>
        <aside>
          <button title="How to play" onClick={() => show(true)}>
            <CircleHelp />
          </button>
          <button
            title={mute ? "Unmute" : "Mute"}
            onClick={() => {
              localStorage.mute = !mute;
              sound(!mute);
            }}
          >
            {mute ? <VolumeX /> : <Volume2 />}
          </button>
          <button
            title="Change theme"
            onClick={() => {
              localStorage.dark = !dark;
              theme(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </aside>
      </header>
      <main key={screen}>
        {screen === "home" || online ? (
          <>
            <Logo />
            <h1>{online ? "Play Online" : "Three letters. One winner."}</h1>
            {online ? (
              <>
                {action(
                  Plus,
                  "Create Room",
                  "Invite a friend to play",
                  "create",
                  "yellow",
                )}
                {action(
                  DoorOpen,
                  "Join Room",
                  "Enter a room code",
                  "join",
                  "mint",
                )}
              </>
            ) : (
              <>
                {action(
                  Globe,
                  "Play Online",
                  "Invite a friend with a link or code",
                  "online",
                  "yellow",
                )}
                {action(
                  Users,
                  "Play Locally",
                  "Two players on one device",
                  "local",
                  "mint",
                )}
              </>
            )}
            <button
              className="plain"
              onClick={() => (online ? go("home") : show(true))}
            >
              {online ? (
                "← Back"
              ) : (
                <>
                  <CircleHelp size={18} />
                  How to play
                </>
              )}
            </button>
          </>
        ) : screen !== "game" ? (
          <form onSubmit={submit}>
            <h1>
              {local ? "Play Locally" : joining ? "Join Room" : "Create Room"}
            </h1>
            {names.slice(0, local ? 2 : 1).map((v, i) => (
              <label key={i}>
                {local ? "Player " + (i + 1) : "Your name"}
                <input
                  maxLength="20"
                  placeholder={"Player " + (i + 1)}
                  value={v}
                  onChange={(e) =>
                    rename(names.map((x, j) => (j === i ? e.target.value : x)))
                  }
                />
              </label>
            ))}
            {joining ? (
              <label>
                Room code
                <input
                  required
                  minLength="6"
                  maxLength="6"
                  value={code}
                  onChange={(e) => edit(e.target.value.toUpperCase())}
                />
              </label>
            ) : (
              <>
                Grid size
                <section>
                  {sizes.map((n) => (
                    <button
                      type="button"
                      key={n}
                      aria-pressed={n === size}
                      onClick={() => resize(n)}
                    >
                      {n}×{n}
                    </button>
                  ))}
                </section>
              </>
            )}
            <button className="yellow" disabled={busy}>
              {busy
                ? "Connecting…"
                : local
                  ? "Start Game"
                  : joining
                    ? "Join Room"
                    : "Create Room"}{" "}
              <ArrowRight />
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => go(local ? "home" : "online")}
            >
              ← Back
            </button>
          </form>
        ) : (
          <>
            {room && (
              <small>
                {connected ? "● Connected" : "Reconnecting…"} · Room {room.code}
              </small>
            )}
            {players.length === 1 ? (
              <>
                <h1>Waiting for a friend…</h1>
                <h2>{room.code}</h2>
                <button onClick={() => copy(room.code)}>
                  <Copy />
                  Copy code
                </button>
                <button
                  className="yellow"
                  onClick={() => copy(location.origin + "/?room=" + room.code)}
                >
                  <Link />
                  Copy invite link
                </button>
              </>
            ) : (
              <>
                <section>
                  {players.map((name, i) => (
                    <article
                      key={i}
                      className={
                        "p" + i + (!done && g.turn === i ? " active" : "")
                      }
                    >
                      <div>
                        {name}
                        {room && (
                          <small>
                            {room.me === i ? "You · " : ""}
                            {room.online[i] && connected ? "Online" : "Offline"}
                          </small>
                        )}
                      </div>
                      <b>{g.scores[i]}</b>
                    </article>
                  ))}
                </section>
                <div role="status">
                  {done
                    ? g.result === -1
                      ? "It’s a draw!"
                      : players[g.result] + " wins!"
                    : !ready
                      ? "Waiting for reconnection…"
                      : room?.me === g.turn
                        ? "Your turn"
                        : players[g.turn] + "’s turn"}
                </div>
                <Board
                  g={g}
                  locked={
                    done || !ready || busy || (!!room && room.me !== g.turn)
                  }
                  move={(index) =>
                    room
                      ? send({
                          type: "move",
                          index,
                          letter,
                          revision: room.revision,
                        })
                      : historyOf([...past, play(g, index, letter)])
                  }
                />
                {!done && (
                  <section>
                    {["S", "O"].map((l) => (
                      <button
                        key={l}
                        className="letter"
                        aria-pressed={letter === l}
                        onClick={() => pick(l)}
                      >
                        {l}
                      </button>
                    ))}
                  </section>
                )}
                <section>
                  {!room && (
                    <button
                      disabled={past.length < 2}
                      onClick={() => historyOf(past.slice(0, -1))}
                    >
                      <Undo2 />
                      Undo
                    </button>
                  )}
                  <button
                    className={done ? "yellow" : ""}
                    disabled={!ready || vote || busy}
                    onClick={() =>
                      room
                        ? send({ type: "restart", revision: room.revision })
                        : historyOf([fresh(size)])
                    }
                  >
                    <RotateCcw />
                    {vote
                      ? "Waiting for friend…"
                      : room?.votes.length
                        ? "Accept restart"
                        : done
                          ? "Rematch"
                          : "Restart"}
                  </button>
                </section>
              </>
            )}
            <button
              className="plain"
              onClick={() => {
                if (room) {
                  if (connected) send({ type: "leave" });
                  else home();
                } else home();
              }}
            >
              <LogOut size={17} />
              Leave game
            </button>
          </>
        )}
        {msg && <p role="alert">{msg}</p>}
        {!connected && ["join", "create"].includes(screen) && (
          <small>Connecting to server…</small>
        )}
      </main>
      {help && (
        <div className="shade">
          <form role="dialog" aria-label="How to play">
            <h1>How to play</h1>
            <p>
              Choose S or O, then tap an empty square. Both players can use
              either letter.
            </p>
            <p>
              Make SOS across, down or diagonally. Every new line earns a point,
              even when lines overlap. Score and you go again!
            </p>
            <p>
              When the grid fills up, the highest score wins. Equal scores mean
              a draw.
            </p>
            <button type="button" className="mint" onClick={() => show(false)}>
              Got it
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
