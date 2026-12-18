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
          source.includes("../frame") ||
          // 서버는 Node에서만 돌아요. 브라우저 코드가 가져오면 번들이 깨져요
          source.startsWith("@arche/server") ||
          source.includes("../server"),
      );

      expect(crossing).toEqual([]);
    },
  );

  const serverFiles = listSourceFiles(join(ARCHE_ROOT, "server"));

  /**
   * 서버는 webpack 없이 Node가 타입만 지우고 실행해요. 별칭을 풀 수 없어서
   * 상대 경로와 Node 모듈만 쓰고, shell과 frame, knot 코드는 모르는 채로 있어야 해요.
   */
  it.each(serverFiles.map((path) => [relative(ARCHE_ROOT, path), path]))(
    "%s는 Node 모듈과 상대 경로만 가져와요",
    (_, path) => {
      const crossing = readImports(path).filter(
        (source) =>
          !source.startsWith("node:") &&
          !(source.startsWith(".") && source.endsWith(".ts")),
      );
      const reaching = readImports(path).filter(
        (source) =>
          source.includes("/shell") ||
          source.includes("/frame") ||
          source.includes("/src/"),
      );

      expect(crossing).toEqual([]);
      expect(reaching).toEqual([]);
    },
  );

  it("서버와 shell이 함께 보는 약속은 아무것도 가져오지 않아요", () => {
    expect(readImports(join(ARCHE_ROOT, "protocol", "agent.ts"))).toEqual([]);
  });
});
