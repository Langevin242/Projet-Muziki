import LangevincomButton from "./components/LangevincomButton";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { CoucheInstallationMuziki } from "./muzikiFeatures.jsx";

const rootEl = document.getElementById("root");
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <CoucheInstallationMuziki />
      <App />
    <LangevincomButton size={44} />
    </React.StrictMode>
  );
}