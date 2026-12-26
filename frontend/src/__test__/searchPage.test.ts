import { SearchStreamDeltaDto, SearchStreamEvidenceDto } from "@api/dto/search";
import { searchMessagesResponse, searchQuestionAnswerStreamResponse, searchGeneralAnswerStreamResponse } from "@api/mock/responses/search";
import { expect, test, type Locator, type Page } from "@playwright/test";

const GUIDANCE = "지금은 답변을 정리하기 어려워요. 질문을 조금 더 구체적으로 이어서 해주시면 도와드릴게요.";
const DISCONNECTED = "연결이 끊겨 답변을 끝까지 받지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요.";
const PARTIAL = "검증되지 않은 임시 답변";

interface SetScenarioParams { page: Page; scenario: string; }
interface SendParams { page: Page; question: string; }
const setScenario = async ({ page, scenario }: SetScenarioParams) => {
  await page.addInitScript((value) => localStorage.setItem("knot.mock.searchChat", value), scenario);
};
const send = async ({ page, question }: SendParams) => {
  const field = page.getByRole("textbox", { name: "팀 문서와 회의 기록에서 찾아보세요" });
  await field.fill(question);
  await page.getByRole("button", { name: "보내기", exact: true }).click();
};

// 서버가 실패로 끝냈으면 다시 만들게 하고, 연결만 끊겼으면 서버에 남은 답변에 다시 연결하게 해요
const FAILURES = [
  { scenario: "legacy", guidance: GUIDANCE, recovery: "다시 시도" },
  { scenario: "failed", guidance: GUIDANCE, recovery: "다시 시도" },
  { scenario: "disconnected", guidance: DISCONNECTED, recovery: "답변 다시 불러오기" },
  { scenario: "resume500", guidance: DISCONNECTED, recovery: "답변 다시 불러오기" },
];

for (const { scenario, guidance, recovery } of FAILURES) {
  test(`[SEARCH-R5,SEARCH-R8] ${scenario} 상태는 이유에 맞는 안내와 할 수 있는 일을 보여주고 후속 질문을 이어간다`, async ({ page }) => {
    await setScenario({ page, scenario });
    let posts = 0;
    let resumes = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/search/conversations")) posts += 1;
      if (request.url().endsWith("/events")) resumes += 1;
    });
    await page.goto(scenario === "legacy" ? "/workspace/1/chat/10" : "/workspace/1/chat");
    if (scenario !== "legacy") await send({ page, question: "안녕하세요" });
    await expect(page.getByText(guidance)).toBeVisible();
    await expect(page.getByText(PARTIAL)).toHaveCount(0);
    await expect(page.getByText("답변을 만들지 못했어요.", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("button", { name: recovery, exact: true })).toBeEnabled();
    expect(posts).toBe(scenario === "legacy" ? 0 : 1);
    if (scenario === "disconnected" || scenario === "resume500") expect(resumes).toBe(3);
    if (scenario === "legacy" || scenario === "failed") {
      await page.reload();
      await expect(page.getByText(guidance)).toBeVisible();
      await expect(page.getByText(PARTIAL)).toHaveCount(0);
      expect(posts).toBe(scenario === "legacy" ? 0 : 1);
    }
    await send({ page, question: "관련 기록을 알려줘" });
    await expect(page.getByText(searchQuestionAnswerStreamResponse.deltas.map((text) => new SearchStreamDeltaDto({ answerMessageId: searchQuestionAnswerStreamResponse.answerMessageId, text }).text).join(""))).toBeVisible();
    await expect(page.getByRole("button", { name: `기록 ${new SearchStreamEvidenceDto({ answerMessageId: searchQuestionAnswerStreamResponse.answerMessageId, items: searchQuestionAnswerStreamResponse.evidences }).items.length}개에서 찾았어요` })).toBeVisible();
    expect(posts).toBe(scenario === "legacy" ? 1 : 2);
  });
}

test("[SEARCH-R4] 접수 전 오류는 입력을 복원하고 자동으로 재전송하지 않는다", async ({ page }) => {
  await setScenario({ page, scenario: "preaccept" });
  await page.goto("/workspace/1/chat");
  const question = "복원할 질문";
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/search/conversations")) posts += 1;
  });
  await send({ page, question });
  await expect(page.getByRole("textbox", { name: "팀 문서와 회의 기록에서 찾아보세요" })).toHaveValue(question);
  await expect(page.getByText(GUIDANCE)).toHaveCount(0);
  expect(posts).toBe(1);
});

test("[SEARCH-R1,SEARCH-R2,SEARCH-R3] 일반 대화는 출처 버튼 없이 정상 답변을 보여준다", async ({ page }) => {
  await setScenario({ page, scenario: "general" });
  await page.goto("/workspace/1/chat");
  await send({ page, question: "안녕하세요" });
  const expected = searchGeneralAnswerStreamResponse.deltas.map((text) =>
    new SearchStreamDeltaDto({ answerMessageId: searchGeneralAnswerStreamResponse.answerMessageId, text }).text,
  ).join("");
  await expect(page.getByRole("article").last().getByRole("paragraph")).toHaveText(expected);
  await expect(page.getByText("근거를 정리해 답변을 쓰고 있어요")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /기록 .*개에서 찾았어요/ })).toHaveCount(0);
  await expect(page.getByText(GUIDANCE)).toHaveCount(0);
});

test("[SEARCH-R1] 새 질문은 화면 위쪽에 놓이고, 답변이 늘어나도 읽던 자리가 밀리지 않는다", async ({ page }) => {
  // 답변이 화면보다 길어지는 폭과 높이예요
  await page.setViewportSize({ width: 390, height: 844 });
  await setScenario({ page, scenario: "markdown" });
  await page.goto("/workspace/1/chat/10");
  await expect(page.getByRole("article")).toHaveCount(searchMessagesResponse.items.length / 2);

  const field = page.getByRole("textbox", { name: "팀 문서와 회의 기록에서 찾아보세요" });
  await field.fill("이번 주에 정한 것과 남은 것을 정리해 줘");
  await field.press("Enter");

  const question = page.getByText("이번 주에 정한 것과 남은 것을 정리해 줘");
  const getQuestionTop = async () => Math.round((await question.boundingBox())?.y ?? 0);
  await expect(page.getByText("관련 기록을 찾고 있어요")).toBeVisible();
  // 부드럽게 올라가는 동안의 위치가 아니라 멈춘 자리를 재요
  await expect.poll(getQuestionTop).toBeLessThan(150);
  // 느린 환경에서는 움직이는 중에도 잠깐 같은 값이 나와서, 여러 프레임 동안 그대로인지 봐요
  await page.evaluate(() => new Promise<void>((resolve) => {
    const root = document.querySelector("[data-analytics-scroll-root]");
    let lastTop = root?.scrollTop;
    let stillFrames = 0;
    const check = () => {
      stillFrames = root?.scrollTop === lastTop ? stillFrames + 1 : 0;
      lastTop = root?.scrollTop;
      if (stillFrames >= 30) resolve();
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }));
  const startTop = await getQuestionTop();

  await expect(page.getByRole("button", { name: "복사", exact: true })).toHaveCount(searchMessagesResponse.items.length / 2 + 1, { timeout: 15_000 });
  expect(await getQuestionTop()).toBe(startTop);

  // 끝이 화면 아래에 있을 때만 버튼이 떠요. 누르면 끝까지 내려가고 사라져요
  const jumpButton = page.getByRole("button", { name: "최신 답변으로 이동" });
  await jumpButton.click();
  await expect(page.getByRole("button", { name: "복사", exact: true }).last()).toBeInViewport();
  await expect(jumpButton).toHaveCount(0);
});

test("[SEARCH-R1] 여러 줄을 적어 입력창이 커져도 이동 버튼과 답변 끝을 가리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setScenario({ page, scenario: "markdown" });
  await page.goto("/workspace/1/chat/10");
  const field = page.getByRole("textbox", { name: "팀 문서와 회의 기록에서 찾아보세요" });
  await field.fill("이번 주에 정한 것과 남은 것을 정리해 줘");
  await field.press("Enter");
  const copyButtons = page.getByRole("button", { name: "복사", exact: true });
  await expect(copyButtons).toHaveCount(searchMessagesResponse.items.length / 2 + 1, { timeout: 15_000 });

  const jumpButton = page.getByRole("button", { name: "최신 답변으로 이동" });
  /** 독 전체의 위 끝. 입력창보다 독의 안쪽 여백만큼 위예요 */
  const getDockTop = async () => (await page.locator("form", { has: field }).boundingBox())?.y ?? 0;
  const getBottom = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return box ? box.y + box.height : Infinity;
  };
  await expect(jumpButton).toBeVisible();
  const oneLineDockTop = await getDockTop();

  await field.fill(["한 줄", "두 줄", "세 줄", "네 줄", "다섯 줄"].join("\n"));
  await expect.poll(getDockTop).toBeLessThan(oneLineDockTop);
  await expect.poll(() => getBottom(jumpButton)).toBeLessThanOrEqual(await getDockTop());

  await jumpButton.click();
  await expect(jumpButton).toHaveCount(0);
  await expect.poll(() => getBottom(copyButtons.last())).toBeLessThanOrEqual(await getDockTop());
  // 버튼을 눌러도 적던 글을 그대로 이어 적을 수 있어요
  await expect(field).toBeFocused();
});

test("[SEARCH-R6,SEARCH-R7] 받는 중인 답변을 중지하면 서버에 알리고 바로 다음 질문을 적을 수 있다", async ({ page }) => {
  await setScenario({ page, scenario: "markdown" });
  await page.goto("/workspace/1/chat/10");
  let stops = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/stop")) stops += 1;
  });
  await send({ page, question: "중지할 질문" });
  await page.getByRole("button", { name: "답변 중지", exact: true }).click();
  await expect(page.getByText("답변을 중지했어요")).toBeVisible();
  await expect(page.getByRole("button", { name: "보내기", exact: true })).toBeVisible();
  expect(stops).toBe(1);
});

test("[SEARCH-R1] 빈 대화의 추천 질문을 누르면 바로 보내고 답변의 Markdown을 기호 없이 보여준다", async ({ page }) => {
  await setScenario({ page, scenario: "markdown" });
  await page.goto("/workspace/1/chat");
  await page.getByRole("button", { name: /지난번에 정한 거 알려 줘/ }).click();
  const answer = page.getByRole("article").last();
  await expect(answer.getByRole("button", { name: "복사", exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(answer.getByRole("listitem").first()).toContainText("영어 준비 부담: 발표는");
  await expect(answer).not.toContainText("**");
  await expect(answer.getByRole("link", { name: "체크리스트" })).toHaveAttribute("rel", "noopener noreferrer");
});
