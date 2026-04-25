import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import AOS from "aos";

AOS.init({ duration: 700, once: true, easing: "ease-out-cubic" });

createRoot(document.getElementById("root")!).render(<App />);
