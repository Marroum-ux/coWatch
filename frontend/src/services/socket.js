
import { io } from "socket.io-client";
import { URL_SERVEUR } from "./config";

const socket = io(URL_SERVEUR, {
  autoConnect: false,
});

export default socket;
