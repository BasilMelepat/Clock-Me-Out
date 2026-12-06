import { createRoot } from "react-dom/client";
import AppPage from "./AppPage.jsx";
import "./app.css";

// No StrictMode: the app core is imperative and must start exactly once.
createRoot(document.getElementById("root")).render(<AppPage />);
