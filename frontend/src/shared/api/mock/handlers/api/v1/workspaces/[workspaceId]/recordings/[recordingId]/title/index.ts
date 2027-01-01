import { http, HttpResponse } from "msw";

import { documentRecordingsResponse } from "@api/mock/responses/document";
import { renameRecording } from "@api/mock/state/title";
import type { TitleRequest } from "@api/mock/types/title";

// 경로 파라미터가 있어 fetch 상수 대신 패턴을 직접 적어요
export const recordingTitleHandlers = [
  http.patch(
    "*/api/v1/workspaces/:workspaceId/recordings/:recordingId/title",
    async ({ params, request }) => {
      const recordingId = Number(params.recordingId);

      if (
        !documentRecordingsResponse.items.some(
          (item) => item.recordingId === recordingId,
        )
      ) {
        return HttpResponse.json(
          { code: "RECORDING_NOT_FOUND", message: "녹음을 찾을 수 없습니다." },
          { status: 404 },
        );
      }

      const { title } = (await request.json()) as TitleRequest;
      const savedTitle = renameRecording(recordingId, title);

      if (savedTitle === undefined) {
        return HttpResponse.json(
          {
            code: "INVALID_RECORDING_TITLE",
            message: "녹음 제목이 올바르지 않습니다",
          },
          { status: 400 },
        );
      }

      return HttpResponse.json({ recordingId, title: savedTitle });
    },
  ),
];
