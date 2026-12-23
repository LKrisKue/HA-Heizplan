import { define, logVersion } from "../shared/define.ts";
import { HeatingCardEditor } from "./card-editor.ts";
import { HeatingCard } from "./heating-manager-card.ts";

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview: boolean }[];
  }
}

define("heating-manager-card", HeatingCard);
define("heating-manager-card-editor", HeatingCardEditor);

window.customCards ??= [];
if (!window.customCards.some((c) => c.type === "heating-manager-card")) {
  window.customCards.push({
    type: "heating-manager-card",
    name: "Heizung",
    description: "Alle Räume auf einen Blick oder ein Raum mit – / + (alles Weitere im Menüpunkt Heizung)",
    preview: true,
  });
}
logVersion("HEATING-MANAGER-CARD");
