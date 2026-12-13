import LangevincomButton from "./components/LangevincomButton";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { CoucheInstallationMuziki } from "./muzikiFeatures.jsx";
import "./muzikiThemes.css";
import { applyMuzikiTheme, readMuzikiTheme } from "./muzikiThemes";
import { readApiSession } from "./auth/sessionPersistence";

const initialApiSession = readApiSession();
applyMuzikiTheme(
  readMuzikiTheme(localStorage, initialApiSession?.associationId),
  initialApiSession?.associationId,
  localStorage,
  document.documentElement,
);

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    this.setState({ error, info });
    console.error("AppErrorBoundary caught:", error, info);
  }
  render() {
    if (this.state.error) {
      return React.createElement(
        "div",
        { style: { padding: "20px", fontFamily: "monospace", background: "#fff1f2", color: "#881337", whiteSpace: "pre-wrap" } },
        "Erreur interceptee : " + (this.state.error?.message || String(this.state.error)) + "\n\n" + (this.state.error?.stack || "") + "\n\n" + (this.state.info?.componentStack || "")
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById("root");
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <CoucheInstallationMuziki />
      <AppErrorBoundary><App /></AppErrorBoundary>
    <LangevincomButton size={44} />
    </React.StrictMode>
  );
}
