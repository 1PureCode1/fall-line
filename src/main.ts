import "@fontsource-variable/dm-sans";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./styles.css";
import { startApp } from "./app";

try {
  startApp();
} catch (error) {
  console.error(error);
  const runState = document.getElementById("run-state");
  if (runState !== null) {
    runState.textContent = "Could not start";
    runState.setAttribute("data-state", "error");
  }
  const live = document.getElementById("live-region");
  if (live !== null) {
    live.textContent = "Fall Line could not start. Please refresh the page and try again.";
  }
}
