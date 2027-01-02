/** 제목의 최대 길이. 서버와 같은 기준으로 세요 */
const MAX_TITLE_LENGTH = 100;

/** 서버가 저장하는 모양대로 앞뒤 공백을 빼고, 줄바꿈과 이어진 공백을 한 칸으로 바꿔요 */
export const normalizeTitle = (value: string) =>
  value.replace(/\s+/g, " ").trim();

/** 쓸 수 없는 제목이면 그 이유를, 쓸 수 있으면 null을 돌려줘요 */
export const validateTitle = (value: string) => {
  const title = normalizeTitle(value);

  if (/[\u0000-\u001f\u007f-\u009f]/u.test(title)) {
    return "제목에 제어 문자를 넣을 수 없어요.";
  }

  return title.length >= 1 && title.length <= MAX_TITLE_LENGTH
    ? null
    : `제목은 1~${MAX_TITLE_LENGTH}자로 입력해 주세요.`;
};
