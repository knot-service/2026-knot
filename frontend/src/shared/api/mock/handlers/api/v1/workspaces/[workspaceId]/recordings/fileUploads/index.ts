import { http, HttpResponse } from "msw";

import { recordingFileUploadResponse } from "@api/mock/responses/recording";

export const recordingFileUploadsHandlers = [
  // 새 업로드는 201이에요. 같은 requestId의 URL 재발급은 실제 서버가 200으로 줘요
  http.post("*/api/v1/workspaces/:workspaceId/recordings/file-uploads", () =>
    HttpResponse.json(recordingFileUploadResponse, { status: 201 }),
  ),
];
