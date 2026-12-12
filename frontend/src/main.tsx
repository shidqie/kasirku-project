import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { AppProviders } from "./app/providers";
import { router } from "./app/router";
import "./styles/index.css";
import {ButtonAnimations} from "@/components/ui/ButtonAnimations";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ButtonAnimations />
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>
);