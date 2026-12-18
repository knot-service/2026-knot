import type { PickedElement } from "@arche/protocol";

import { readTokens } from "./tokens";

const SOURCE_ATTRIBUTE = "data-locatorjs-id";

/** 요소에서 가장 가까운, 소스 위치가 붙은 조상을 찾아요. 컴포넌트가 속성을 넘기지 않으면 그 안의 요소가 잡혀요 */
export const findSourceElement = (target: Element | null) =>
  target?.closest<HTMLElement>(`[${SOURCE_ATTRIBUTE}]`) ?? null;

export const findBySourceId = (sourceId: string) =>
  document.querySelector<HTMLElement>(
    `[${SOURCE_ATTRIBUTE}="${CSS.escape(sourceId)}"]`,
  );

/** 요소가 어느 파일 몇째 줄의 JSX에서 왔는지 읽어요 */
export const describeElement = (element: HTMLElement): PickedElement | null => {
  const sourceId = element.getAttribute(SOURCE_ATTRIBUTE);
  if (!sourceId) return null;

  const separator = sourceId.lastIndexOf("::");
  const fileKey = sourceId.slice(0, separator);
  const expressionId = Number(sourceId.slice(separator + 2));
  const file = window.__LOCATOR_DATA__?.[fileKey];
  const expression = file?.expressions[expressionId];
  if (!file || !expression) return null;

  const component =
    expression.wrappingComponentId === null
      ? undefined
      : file.components[expression.wrappingComponentId];
  const styled = file.styledDefinitions.find(
    (definition) => definition.name === expression.name,
  );
  const bounds = element.getBoundingClientRect();

  return {
    sourceId,
    tagName: element.tagName.toLowerCase(),
    componentName: component?.name ?? "알 수 없음",
    elementName: expression.name,
    filePath: file.filePath.replace(/^\//, ""),
    line: expression.loc.start.line,
    column: expression.loc.start.column,
    styled:
      styled?.name && styled.htmlTag
        ? {
            name: styled.name,
            line: styled.loc.start.line,
            htmlTag: styled.htmlTag,
          }
        : undefined,
    tokens: readTokens(element),
    rect: {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    },
  };
};
