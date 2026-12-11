import { initializeUserApp } from "./core/app.init.js";

async function startUserApp() {
  await initializeUserApp();
}

startUserApp().catch((error) => {
  console.error("[BizFlow] Unexpected User startup error.", error);
});
