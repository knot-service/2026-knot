import { test, expect } from "@playwright/test";

test("사용자 목록의 두 정렬 방향과 페이지 이동을 서버에 전달한다", async ({
  page,
}) => {
  const rows = [
    {
      memberId: 7,
      nickname: "가람",
      recordingCount: 2,
      workspaceCount: 3,
      latestRecordingSavedAt: "2026-12-02T00:00:00Z",
    },
    {
      memberId: 8,
      nickname: "나래",
      recordingCount: 4,
      workspaceCount: 1,
      latestRecordingSavedAt: "2026-12-01T00:00:00Z",
    },
  ];
  const requests: string[] = [];
  await page.route("**/api/v1/admin/members?*", async (route) => {
    const { searchParams } = new URL(route.request().url());
    const sort = searchParams.get("sort");
    const direction = searchParams.get("direction");
    const currentPage = searchParams.get("page");
    requests.push([sort, direction, currentPage].join(":"));
    const ascending = sort === "name" || sort === "recordingCount";
    const reversed = ascending === (direction === "desc");
    const sorted = reversed ? [...rows].reverse() : rows;
    await route.fulfill({
      json: {
        items: currentPage === "1" ? sorted.slice(1) : sorted,
        hasNext: currentPage === "0",
      },
    });
  });
  await page.goto("/admin");
  await expect(page).toHaveTitle("Knot 관리자 페이지");
  const table = page.getByRole("table", { name: "사용자 목록" });
  const headings = table.getByRole("columnheader");
  await expect(headings).toHaveText([
    "이름↑",
    "녹음 수↕",
    "워크스페이스 수↕",
    "최근 녹음 저장 시각↕",
  ]);
  await expect(table.getByRole("row").nth(1)).toContainText("가람");
  await expect(table.getByRole("row").nth(1).locator("time")).toHaveAttribute(
    "datetime",
    rows[0].latestRecordingSavedAt,
  );
  await table.getByRole("button", { name: "이름", exact: true }).click();
  await expect(table.getByRole("row").nth(1)).toContainText("나래");
  await expect(headings.first()).toHaveAttribute("aria-sort", "descending");
  await table.getByRole("button", { name: "최근 녹음 저장 시각" }).click();
  await expect(table.getByRole("row").nth(1)).toContainText("가람");
  await expect(headings.last()).toHaveAttribute("aria-sort", "descending");
  await page.getByRole("button", { name: "다음" }).click();
  await expect(table.getByRole("row").nth(1)).toContainText("나래");
  await table.getByRole("button", { name: "최근 녹음 저장 시각" }).click();
  await expect(headings.last()).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("row").nth(1)).toContainText("나래");
  const recordingCount = table.getByRole("button", {
    name: "녹음 수",
    exact: true,
  });
  await recordingCount.click();
  await expect(headings.nth(1)).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("row").nth(1)).toContainText("나래");
  await recordingCount.click();
  await expect(headings.nth(1)).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("row").nth(1)).toContainText("가람");
  const workspaceCount = table.getByRole("button", {
    name: "워크스페이스 수",
    exact: true,
  });
  await workspaceCount.click();
  await expect(headings.nth(2)).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("row").nth(1)).toContainText("가람");
  await workspaceCount.click();
  await expect(headings.nth(2)).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("row").nth(1)).toContainText("나래");
  expect(requests).toEqual([
    "name:asc:0",
    "name:desc:0",
    "recentRecording:desc:0",
    "recentRecording:desc:1",
    "recentRecording:asc:0",
    "recordingCount:desc:0",
    "recordingCount:asc:0",
    "workspaceCount:desc:0",
    "workspaceCount:asc:0",
  ]);
});

test("사용자와 워크스페이스에서 동일한 녹음과 준비된 결과를 찾는다", async ({
  page,
}) => {
  const recording = {
    recordingId: 81,
    title: "회의",
    memberId: 7,
    nickname: "준호",
    workspaceId: 9,
    workspaceName: "개발",
    status: "ENDED",
    startedAt: "2026-11-20T12:00:00Z",
  };
  const workspace = {
    workspaceId: 9,
    name: "개발",
    memberCount: 2,
    latestRecordingSavedAt: recording.startedAt,
  };
  const requests: string[] = [];
  await page.route("**/api/v1/admin/**", async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const path = url.pathname.replace("/api/v1/admin/", "");
    const rows =
      path === "members"
        ? [
            {
              memberId: 7,
              nickname: "준호",
              recordingCount: 1,
              workspaceCount: 1,
              latestRecordingSavedAt: recording.startedAt,
            },
          ]
        : path === "workspaces"
          ? [workspace]
          : path === "workspaces/9/members"
            ? [
                { memberId: 7, nickname: "준호", role: "OWNER" },
                { memberId: 8, nickname: "가람", role: "MEMBER" },
              ]
            : [recording];
    await route.fulfill({
      json:
        path === "workspaces/9"
          ? workspace
          : path === "recordings/81"
            ? {
                ...recording,
                documentStatus: "COMPLETED",
                audioStatus: "AVAILABLE",
                documents: [
                  { documentId: 1, title: "결과", content: "결정 내용" },
                ],
                summary: { status: "FAILED", content: null },
              }
            : { items: rows, hasNext: false },
    });
  });
  await page.goto("/admin");
  await page.getByRole("link", { name: "준호" }).click();
  await page.getByRole("link", { name: "직접 만든 녹음" }).click();
  await page.getByRole("link", { name: "회의" }).click();
  await expect(
    page.getByRole("heading", { name: "원본 음성 재생" }),
  ).toBeVisible();
  await expect(page.getByText("결정 내용")).toBeHidden();
  await expect(page.getByText("생성 실패")).toBeHidden();
  await page.getByText("요약", { exact: true }).click();
  await expect(page.getByText("생성 실패")).toBeVisible();
  await expect(page.getByText("결정 내용")).toBeHidden();
  await page.getByText("문서", { exact: true }).click();
  await expect(page.getByText("결정 내용")).toBeVisible();
  await expect(page.locator("audio")).toHaveAttribute(
    "src",
    /\/api\/v1\/admin\/recordings\/81\/audio$/,
  );
  await page.getByRole("link", { name: "개발", exact: true }).click();
  const members = page.getByRole("table", { name: "워크스페이스 멤버" });
  await expect(members.getByRole("row", { name: /준호.*오너/ })).toBeVisible();
  await expect(members.getByRole("row", { name: /가람.*멤버/ })).toBeVisible();
  await page
    .getByRole("navigation", { name: "워크스페이스 상세" })
    .getByRole("link", { name: "녹음" })
    .click();
  await expect(page.getByRole("link", { name: "회의" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "관리자 메뉴" })
    .getByRole("link", { name: "워크스페이스" })
    .click();
  const workspaces = page.getByRole("table", { name: "워크스페이스 목록" });
  await expect(workspaces.getByRole("row", { name: /개발.*2/ })).toBeVisible();
  await expect(workspaces.locator("time")).toHaveAttribute(
    "datetime",
    recording.startedAt,
  );
  expect(requests).toContain("/api/v1/admin/workspaces?memberId=7&page=0");
  expect(requests).toContain("/api/v1/admin/recordings?memberId=7&page=0");
  expect(requests).toContain("/api/v1/admin/recordings?workspaceId=9&page=0");
});

test("권한 없는 계정이 직접 열면 녹음 내용을 표시하지 않는다", async ({
  page,
}) => {
  await page.route("**/api/v1/admin/**", (route) =>
    route.fulfill({ status: 403, json: { code: "ADMIN_ACCESS_DENIED" } }),
  );
  await page.goto("/admin/recordings/81");
  await expect(page.getByRole("alert")).toContainText("운영 권한이 없는 계정");
  await expect(page.locator("audio")).toHaveCount(0);
});
