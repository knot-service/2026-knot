import {
  PatchDocumentTitleResponseDto,
  type PatchDocumentTitleRequestDto,
  type PatchDocumentTitleResponseRaw,
} from "@api/dto/document";
import { DOCUMENT_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/documents/[documentId]";
import { httpClient } from "@api/httpClient";

export const DOCUMENT_TITLE_API_PATH = (
  workspaceId: number,
  documentId: number,
) => `${DOCUMENT_API_PATH(workspaceId, documentId)}/title`;

interface RenameDocumentApiParams {
  workspaceId: number;
  documentId: number;
  body: PatchDocumentTitleRequestDto;
}

/**
 * @description 문서 제목을 고칩니다. 실패는 `400` 쓸 수 없는 제목 · `401` 미인증 · `403` 워크스페이스 멤버 아님 · `404` 문서 없음으로 구분해요
 * @param params - 워크스페이스 ID·문서 ID·요청 본문
 * @returns 서버가 공백을 정리해 저장한 제목
 * @example
 * const { title } = await renameDocumentApi({ workspaceId: 1, documentId: 101, body });
 */
export const renameDocumentApi = async ({
  workspaceId,
  documentId,
  body,
}: RenameDocumentApiParams) => {
  const response = await httpClient<PatchDocumentTitleResponseRaw>({
    method: "patch",
    url: DOCUMENT_TITLE_API_PATH(workspaceId, documentId),
    data: body,
  });

  return new PatchDocumentTitleResponseDto(response.data);
};
