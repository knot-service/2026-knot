import "./styles/tokens.css";
import "./styles/app.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";

const root = document.getElementById("arche");
if (!root) throw new Error("#arche 자리가 없어요");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
