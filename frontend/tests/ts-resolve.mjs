// Lets `node --test` run the app's TypeScript modules with no test framework: Node strips
// the types itself; this hook adds the ".ts" that the app's imports leave out and maps
// the "@/" alias to src/, as tsconfig.json does.
import { register } from "node:module";

register(
  "data:text/javascript," +
    encodeURIComponent(`
      import { existsSync } from "node:fs";
      import { fileURLToPath, pathToFileURL } from "node:url";
      const SRC = ${JSON.stringify(new URL("../src/", import.meta.url).href)};
      export async function resolve(specifier, context, next) {
        let spec = specifier.startsWith("@/") ? SRC + specifier.slice(2) : specifier;
        const isPath = spec.startsWith(".") || spec.startsWith("file:");
        if (isPath && !/\\.[cm]?[jt]sx?$/.test(spec)) {
          const base = new URL(spec, context.parentURL);
          for (const ext of [".ts", ".tsx", "/index.ts"]) {
            const candidate = new URL(base.href + ext);
            if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
          }
        }
        return next(spec, context);
      }
    `)
);
