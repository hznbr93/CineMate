import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier === "@/lib/server/auth") return { shortCircuit: true, url: "data:text/javascript,export const clientIp=async()=> 'test'" };
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export{}" };
    if (specifier.startsWith("@/") || specifier.startsWith(".")) {
      const url = specifier.startsWith("@/")
        ? new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url)
        : new URL(specifier + ".ts", context.parentURL);
      if (url.protocol === "file:" && existsSync(fileURLToPath(url))) return { shortCircuit: true, url: url.href };
    }
    return next(specifier, context);
  },
});