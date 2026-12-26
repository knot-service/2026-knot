/**
 * 입력기가 글자를 조립하면서 쓰는 키인지 알려 줘요. 이런 키는 글자를 확정하거나 취소하는 데 쓰여, 독의 단축키로 읽으면 안 돼요.
 *
 * Safari는 조립을 끝내는 `keydown`을 `compositionend` 뒤에 보내 `isComposing`이 `false`예요(WebKit 버그 165004).
 * 그래도 `keyCode`는 입력기가 처리 중이라는 뜻의 229로 오므로 함께 봐요.
 *
 * @example
 * isComposingKey({ isComposing: false, keyCode: 229 }); // true (Safari에서 "녕"을 확정하는 Enter)
 * isComposingKey({ isComposing: false, keyCode: 13 }); // false (조립이 끝난 뒤의 Enter)
 */
export const isComposingKey = ({
  isComposing,
  keyCode,
}: Pick<KeyboardEvent, "isComposing" | "keyCode">) => isComposing || keyCode === 229;
