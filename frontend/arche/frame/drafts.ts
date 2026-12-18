import type { Draft } from "@arche/draft";
import type { DraftSummary } from "@arche/protocol";

/**
 * knot 소스에서 `*.draft.tsx`를 모두 모아요. 시안을 등록하는 목록은 따로 없고,
 * 파일을 만들면 바로 arche에 나타나요.
 */
const context = import.meta.webpackContext("../../src", {
  recursive: true,
  regExp: /\.draft\.tsx$/,
});

const isDraft = (value: unknown): value is Draft =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  "states" in value;

export const loadDrafts = () =>
  context
    .keys()
    .map((key) => (context(key) as { default?: unknown }).default)
    .filter(isDraft)
    .sort((a, b) => a.title.localeCompare(b.title, "ko"));

export const toSummary = (draft: Draft): DraftSummary => ({
  id: draft.id,
  title: draft.title,
  sourcePath: draft.sourcePath,
  requirements: draft.requirements,
  states: draft.states.map(({ id, name, description }) => ({
    id,
    name,
    description,
  })),
  journey: draft.journey,
});
