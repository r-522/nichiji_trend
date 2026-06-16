/** Entry point: wait for the DOM, then mount the studio. */
import { mountApp } from "./ui.js";
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountApp);
}
else {
    mountApp();
}
//# sourceMappingURL=main.js.map