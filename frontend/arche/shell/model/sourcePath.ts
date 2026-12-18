/** 긴 소스 경로를 흐리게 둘 앞부분과 읽을 끝부분(폴더와 파일)으로 나눠요 */
export const splitSourcePath = (path: string) => {
  const parts = path.split("/");

  return {
    directory: parts.length > 2 ? `${parts.slice(0, -2).join("/")}/` : "",
    tail: parts.slice(-2).join("/"),
  };
};
