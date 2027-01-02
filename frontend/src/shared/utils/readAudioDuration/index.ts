/** 이 시간 안에 길이를 읽지 못하면 모르는 것으로 봐요 */
const READ_TIMEOUT_MS = 10_000;

/**
 * @description 음성 파일의 재생 길이(ms)를 브라우저로 읽어요
 * @param file - 길이를 읽을 파일
 * @returns 재생 길이(ms). 브라우저가 읽지 못하는 형식이거나 길이 정보가 없으면 `null`
 * @example
 * const durationMs = await readAudioDuration(file); // 754_000
 */
export const readAudioDuration = (file: Blob) =>
  new Promise<number | null>((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();

    const finish = (durationMs: number | null) => {
      clearTimeout(timeoutId);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(durationMs);
    };
    const timeoutId = setTimeout(() => finish(null), READ_TIMEOUT_MS);

    audio.preload = "metadata";
    // 브라우저가 녹음한 webm은 길이 정보가 없어 Infinity로 와요
    audio.onloadedmetadata = () =>
      finish(Number.isFinite(audio.duration) ? audio.duration * 1000 : null);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
