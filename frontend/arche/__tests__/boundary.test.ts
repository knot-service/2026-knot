import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * arche의 경계를 지켜요. shell과 protocol은 knot 코드를 모르고,
 * frame과는 protocol 메시지로만 이야기해야 knot 밖으로 옮길 수 있어요.
 */
const ARCHE_ROOT = join(__dirname, "..");
const KNOT_ALIASES = [
  "@/",
  "@pages/",
  "@widgets/",
  "@features/",
  "@routes/",
  "@api/",
  "@composites/",
  "@primitives/",
  "@constants/",
  "@provider/",
  "@hooks/",
  "@utils/",
  "@store/",
];

const listSourceFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return listSourceFiles(path);

    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

const readImports = (path: string) =>
  [...readFileSync(path, "utf8").matchAll(/from\s+["']([^"']+)["']/g)].map(
    (match) => match[1],
  );

describe("arche 경계", () => {
  const files = ["shell", "protocol"].flatMap((folder) =>
    listSourceFiles(join(ARCHE_ROOT, folder)),
  );

  it.each(files.map((path) => [relative(ARCHE_ROOT, path), path]))(
    "%s는 knot 코드와 frame을 가져오지 않아요",
    (_, path) => {
      const imports = readImports(path);

      const crossing = imports.filter(
        (source) =>
          KNOT_ALIASES.some((alias) => source.startsWith(alias)) ||
          source.startsWith("@arche/frame") ||
          source.includes("/src/") ||
          source.includes("../frame"),
      );

      expect(crossing).toEqual([]);
    },
  );
});
