import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import HistoriqueDemo from "./HistoriqueDemo";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <HistoriqueDemo />
  </StrictMode>
);
