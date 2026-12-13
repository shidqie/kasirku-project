import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { Providers } from "./app/providers";
import { router } from "./app/router";
import "./styles/index.css";
import {ButtonAnimations} from "@/components/ui/ButtonAnimations";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ButtonAnimations />
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>
);