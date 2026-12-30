import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { router } from "./app/router.tsx";
import "@fontsource-variable/manrope";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Stay could not find the app root.");

createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
