import { http, HttpResponse } from "msw";

import { recordingFileUploadCompleteResponse } from "@api/mock/responses/recording";

export const recordingFileUploadCompleteHandlers = [
  // 같은 uploadId 재호출도 실제 서버는 처음 만든 녹음을 200으로 줘요
  http.post(
    "*/api/v1/workspaces/:workspaceId/recordings/file-uploads/:uploadId/complete",
    () => HttpResponse.json(recordingFileUploadCompleteResponse),
  ),
];
