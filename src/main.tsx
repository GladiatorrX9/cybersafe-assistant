import "@fontsource-variable/anek-devanagari/wght.css";
import "./styles.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

/**
 * Text is drawn once, in its final font. If the font is slow, this visit uses the phone's own font to the end,
 * because swapping it in later makes everything on the page change size.
 */
async function fontsReady(): Promise<boolean> {
  const face = '"Anek Devanagari Variable"';
  const loaded = Promise.all([document.fonts.load(`400 17px ${face}`, "Aa"), document.fonts.load(`400 17px ${face}`, "सा")]).then((f) => f.every((x) => x.length > 0), () => false);
  return Promise.race([loaded, new Promise<boolean>((r) => setTimeout(r, 1500, false))]);
}

if (!("fonts" in document) || !(await fontsReady())) document.documentElement.classList.add("own-font");
createRoot(document.getElementById("root")!).render(<App />);
