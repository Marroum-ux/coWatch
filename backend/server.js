import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { Server } from "socket.io";
import "dotenv/config";
import pool from "./config/db.js";
import salonRoutes from "./routes/salonRoutes.js";
import playlistRoutes from "./routes/playlistRoutes.js";
import historiqueRoutes from "./routes/historiqueRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";
import { enregistrer as enregistrerSalon } from "./socket/salonHandler.js";
import { enregistrer as enregistrerChat } from "./socket/chatHandler.js";
import { enregistrer as enregistrerVideo } from "./socket/videoHandler.js";
import { initIO } from "./socket/io.js";


const app = express();
const server = createServer(app);

const ORIGINES_AUTORISEES =
  /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):5173$/;

const ORIGINES_EN_PLUS = (process.env.ORIGINES_EN_PLUS || "")
  .split(",")
  .map((origine) => origine.trim())
  .filter(Boolean);

function verifierOrigine(origine, callback) {
  callback(
    null,
    !origine || ORIGINES_AUTORISEES.test(origine) || ORIGINES_EN_PLUS.includes(origine)
  );
}

app.use(cors({ origin: verifierOrigine }));
app.use(express.json());
app.use("/api/health", healthRoutes);


app.use("/api/salons", salonRoutes);
app.use("/api/salons", playlistRoutes);
app.use("/api/salons", historiqueRoutes);

const io = new Server(server, {
  cors: { origin: verifierOrigine },
});
initIO(io);


io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  // F01 + F03 : salon et participants
  enregistrerSalon(io, socket);

  // F03 : chat
  enregistrerChat(io, socket);

  // F02 : vidéo synchronisée
  enregistrerVideo(io, socket);


  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

server.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});