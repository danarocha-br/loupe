// The surface a Foundations section draws in: the real shadow root, under the package's
// stylesheet, so a sample draws from the tokens as a primitive does. In the page's theme:
// the Colour and Shadow rows show both themes' values side by side whatever it is.

import { createContext, type ReactNode, useContext } from "react";
import { Surface, type Theme } from "../../../src/surface/index.js";
import type { StageSettings } from "../page.js";

/** The page's theme, light or dark, which the shell provides (`index.tsx`). */
export const PageThemeContext = createContext<Theme>("light");

export function Sheet({ settings, children }: { settings: StageSettings; children: ReactNode }) {
  const theme = useContext(PageThemeContext);
  return (
    <Surface stylesheet={settings.stylesheet} textSize={settings.textSize} theme={theme}>
      {children}
    </Surface>
  );
}
