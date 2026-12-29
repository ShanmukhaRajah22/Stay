import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { router } from "./app/router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Stay could not find the app root.");

createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
