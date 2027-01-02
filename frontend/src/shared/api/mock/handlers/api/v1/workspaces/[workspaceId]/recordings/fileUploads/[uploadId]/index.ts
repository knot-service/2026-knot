import { http, HttpResponse } from "msw";

export const recordingFileUploadHandlers = [
  http.delete(
    "*/api/v1/workspaces/:workspaceId/recordings/file-uploads/:uploadId",
    () => new HttpResponse(null, { status: 204 }),
  ),
];
