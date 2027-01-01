import { http, HttpResponse } from "msw";

import { findDocumentDetail } from "@api/mock/state/document";
import { renameDocument } from "@api/mock/state/title";
import type { TitleRequest } from "@api/mock/types/title";

// 경로 파라미터가 있어 fetch 상수 대신 패턴을 직접 적어요
export const documentTitleHandlers = [
  http.patch(
    "*/api/v1/workspaces/:workspaceId/documents/:documentId/title",
    async ({ params, request }) => {
      const documentId = Number(params.documentId);

      if (findDocumentDetail(documentId) === undefined) {
        return HttpResponse.json(
          { code: "DOCUMENT_NOT_FOUND", message: "문서를 찾을 수 없습니다." },
          { status: 404 },
        );
      }

      const { title } = (await request.json()) as TitleRequest;
      const savedTitle = renameDocument(documentId, title);

      if (savedTitle === undefined) {
        return HttpResponse.json(
          {
            code: "INVALID_DOCUMENT_TITLE",
            message: "문서 제목이 올바르지 않습니다",
          },
          { status: 400 },
        );
      }

      return HttpResponse.json({ documentId, title: savedTitle });
    },
  ),
];
