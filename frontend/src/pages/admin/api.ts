import { httpClient } from "@api/httpClient";
import { isHttpError, HTTP_ERROR_TYPE } from "@api/httpClient/error";

export const ADMIN_API = "/api/v1/admin";
export interface Member {
  memberId: number;
  nickname: string;
  recordingCount: number;
  workspaceCount: number;
  latestRecordingSavedAt: string | null;
}
export interface Workspace {
  workspaceId: number;
  name: string;
  memberCount: number;
  latestRecordingSavedAt: string | null;
}
export interface WorkspaceMember {
  memberId: number;
  nickname: string;
  role: "OWNER" | "MEMBER";
}
export const MEMBER_SORTS = [
  "name",
  "recordingCount",
  "workspaceCount",
  "recentRecording",
] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number];
export type SortDirection = "asc" | "desc";
export type Recording = {
  recordingId: number;
  title: string | null;
  memberId: number;
  nickname: string;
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
