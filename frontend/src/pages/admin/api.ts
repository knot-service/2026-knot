import { httpClient } from "@api/httpClient";
import { isHttpError, HTTP_ERROR_TYPE } from "@api/httpClient/error";

export const ADMIN_API = "/api/v1/admin";
export type Member = { memberId: number; nickname: string };
export type Workspace = { workspaceId: number; name: string };
export type Recording = Member & {
  recordingId: number;
  title: string | null;
  workspaceId: number;
  workspaceName: string;
  startedAt: string;
  status: string;
};
export type Detail = Recording & {
  documentStatus: string;
  audioStatus: string;
  documents: { documentId: number; title: string; content: string }[];
  summary: { status: string; content: string | null } | null;
};
export type Page<T> = { items: T[]; hasNext: boolean };

export async function load<T>(path: string, signal: AbortSignal) {
  return (await httpClient.get<T>(ADMIN_API + path, { signal })).data;
}

export function errorMessage(error: unknown) {
  if (isHttpError(error, HTTP_ERROR_TYPE.unauthorized))
    return "로그인이 필요합니다.";
  if (isHttpError(error, HTTP_ERROR_TYPE.forbidden))
    return "운영 권한이 없는 계정입니다.";
  if (isHttpError(error, HTTP_ERROR_TYPE.notFound))
    return "조회 대상을 찾을 수 없습니다.";
  return "자료를 불러오지 못했습니다.";
}
