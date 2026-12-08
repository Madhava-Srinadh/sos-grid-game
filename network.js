import { io } from "socket.io-client";
export const socket = io({ autoConnect: false });
export const invite = new URLSearchParams(location.search)
  .get("room")
  ?.toUpperCase();
export function session() {
  return JSON.parse(sessionStorage.matchSOS || "null");
}
export function request(action) {
  return socket
    .timeout(9000)
    .emitWithAck("action", action)
    .then((res) => {
      if (res.error) throw Error(res.error);
      if (res.token) sessionStorage.matchSOS = JSON.stringify(res);
    });
}
