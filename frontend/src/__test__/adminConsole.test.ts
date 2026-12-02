import { test, expect } from "@playwright/test";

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
  const requests: string[] = [];
  await page.route("**/api/v1/admin/**", async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const path = url.pathname.replace("/api/v1/admin/", "");
    const rows =
      path === "members"
        ? [{ memberId: 7, nickname: "준호" }]
        : path === "workspaces"
          ? [{ workspaceId: 9, name: "개발" }]
          : [recording];
    await route.fulfill({
      json:
        path === "recordings/81"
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
  await expect(page.getByText("결정 내용")).toBeVisible();
  await expect(page.getByText("생성 실패")).toBeVisible();
  await expect(page.locator("audio")).toHaveAttribute(
    "src",
    /\/api\/v1\/admin\/recordings\/81\/audio$/,
  );
  await page.getByRole("link", { name: "개발", exact: true }).click();
  await expect(page.getByRole("link", { name: "회의" })).toBeVisible();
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
