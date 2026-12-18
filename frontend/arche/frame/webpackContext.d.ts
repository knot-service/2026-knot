/** webpack이 빌드할 때 폴더를 훑어 모듈을 모아 주는 `import.meta.webpackContext`의 타입이에요 */
interface ImportMeta {
  webpackContext(
    request: string,
    options: { recursive?: boolean; regExp?: RegExp },
  ): {
    keys(): string[];
    (id: string): unknown;
  };
}

/** @locator/babel-jsx가 개발 빌드에서 파일마다 남기는 소스 위치예요 */
interface Window {
  __LOCATOR_DATA__?: Record<string, LocatorFileData>;
}

interface LocatorLoc {
  start: { line: number; column: number };
}

interface LocatorFileData {
  filePath: string;
  projectPath: string;
  expressions: {
    name: string;
    loc: LocatorLoc;
    wrappingComponentId: number | null;
  }[];
  styledDefinitions: { name?: string; loc: LocatorLoc; htmlTag?: string }[];
  components: { name?: string; loc: LocatorLoc }[];
}
