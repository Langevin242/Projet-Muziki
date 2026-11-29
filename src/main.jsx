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
    </React.StrictMode>
  );
}