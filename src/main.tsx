import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PerformanceDashboard } from "@/components/PerformanceDashboard";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <TooltipProvider>
        <App />
        <PerformanceDashboard />
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>,
);
