// 고친 제목. 기본 응답(responses)은 테스트의 기대값으로도 쓰여서 바꾸지 않고, 바뀐 것만 여기에 적어요
const recordingTitles = new Map<number, string>();
const documentTitles = new Map<number, string>();

/** 고친 제목을 지워 기본 응답 상태로 되돌려요. 테스트와 스토리 사이에 불러요 */
export const resetTitleMockState = () => {
  recordingTitles.clear();
  documentTitles.clear();
};

/** 서버처럼 이어진 공백을 한 칸으로 바꾸고 앞뒤 공백을 빼요. 쓸 수 없는 제목이면 undefined예요 */
const normalize = (title: string) => {
  const normalized = title.replace(/\s+/g, " ").trim();

  return normalized.length >= 1 && normalized.length <= 100
    ? normalized
    : undefined;
};

export const renameRecording = (recordingId: number, title: string) => {
  const saved = normalize(title);

  if (saved !== undefined) recordingTitles.set(recordingId, saved);

  return saved;
};

export const renameDocument = (documentId: number, title: string) => {
  const saved = normalize(title);

  if (saved !== undefined) documentTitles.set(documentId, saved);

  return saved;
};

/** 고친 녹음 제목이 있으면 그 제목으로 바꿔 돌려줘요 */
export const withRecordingTitle = <
  T extends { recordingId: number; title: string },
>(
  recording: T,
): T => ({
  ...recording,
  title: recordingTitles.get(recording.recordingId) ?? recording.title,
});

/** 고친 문서 제목이 있으면 그 제목으로 바꿔 돌려줘요 */
export const withDocumentTitle = <T extends { id: number; title: string }>(
  document: T,
): T => ({
  ...document,
  title: documentTitles.get(document.id) ?? document.title,
});
