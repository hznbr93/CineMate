import { PHASE_PRODUCTION_BUILD } from "next/constants";
export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD
  )
    return;
  const { initializeAdmin } = await import("./lib/server/initialize-admin");
  await initializeAdmin();
  const { startBoxOfficeSync } = await import("./lib/server/boxoffice-sync");
  startBoxOfficeSync();
}
