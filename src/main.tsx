import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./lib/auth";
import { ToastProvider } from "./components/ui/Toast";
import "./index.css";

if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  if (params.has("mock")) {
    localStorage.setItem("mirshare_mock", params.get("mock") === "0" ? "" : "1");
  }
  if (localStorage.getItem("mirshare_mock") === "1") {
    const { installDevMock } = await import("./lib/devMock");
    installDevMock();
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
