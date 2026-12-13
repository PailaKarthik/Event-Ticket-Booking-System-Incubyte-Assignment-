import "@fontsource-variable/outfit";
import "@fontsource-variable/inter";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing React root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
