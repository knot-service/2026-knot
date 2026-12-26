import { TOAST_MESSAGES } from "@constants/toastMessages";
import useOutsideClick from "@hooks/common/useOutsideClick";
import useConversationId from "@hooks/domain/search/useConversationId";
import useSearchAnswerControl from "@hooks/domain/search/useSearchAnswerControl";
import useSearchAnswerStatus from "@hooks/domain/search/useSearchAnswerStatus";
import useWorkspaceNav from "@hooks/domain/workspace/useWorkspaceNav";
import { useToast } from "@provider/context/toastContext";
import { useSearchDraftStore } from "@store/searchDraftStore";
import { captureAnalyticsEvent } from "@utils/captureAnalyticsEvent";
import { getQuestionSendFailureToast } from "@utils/getQuestionSendFailureToast";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { useParams } from "react-router";

import { isComposingKey } from "../utils/isComposingKey";
import { useKeepFieldFocused } from "./useKeepFieldFocused";
import { useTypeToStartChat } from "./useTypeToStartChat";

/**
 * 하단 독의 열림 상태와 질문 입력을 다룹니다.
 *
 * 접혀 있을 때는 동그란 버튼 하나뿐이고, 누르면 입력창이 펼쳐지면서 커서가 바로 입력창에 놓여요.
 * 화면 아무 데서나 글자를 쳐도 같은 자리로 이어져요(`useTypeToStartChat`).
 * 한글 첫 글자가 갈라지지 않게, 커서가 아무 데도 없으면 접혀 있어도 입력창에 둬요(`useKeepFieldFocused`).
 * 접힌 독에서 글자가 들어오면 같은 입력창 그대로 펼쳐요.
 * 독 바깥을 누르면 다시 접힙니다. 적던 글은 지우지 않고 들고 있다가 다시 열 때 그대로 돌려줘요.
 * 탐색 화면은 채팅이 곧 화면 자체라 독을 늘 펼쳐 둡니다. 그래서 그 화면에서는 접히지 않고 입력만 비워져요.
 *
 * 질문은 홈·탐색 어디서든 이 자리에서 바로 보냅니다. 탐색 대화 화면이면 그 대화에 이어 묻고, 아니면 새 대화를 시작해요.
 * 새 대화는 서버가 접수하면 그 대화 주소로 옮겨 가요(`useSearchAnswerControl`).
 * 보내면 입력창을 바로 비우고, 접수 전에 거절되면 보낸 질문을 되돌려 다시 보낼 수 있게 하고 오류 토스트로 알려요(SEARCH-R4).
 * 답변을 기다리거나 받는 중에는 보내지 않아요(SEARCH-R6). 받는 중에는 답변을 중지할 수 있고, 중지하지 못하면 토스트로 알려요(SEARCH-R7).
 *
 * 접힌 독이 펼쳐지면 버튼으로 열었는지, 글자를 쳐서 열었는지를 사용 기록(`dock_chat_opened`)으로 남겨요.
 */
export const useWorkspaceDock = () => {
  const { workspaceId } = useParams();
  const { conversationId } = useConversationId();
  const { isChatActive } = useWorkspaceNav();
  const { sendQuestion, stopAnswer } = useSearchAnswerControl();
  const { isAnswerPending, isStreaming } = useSearchAnswerStatus();
  const draft = useSearchDraftStore((state) => state.draft);
  const clearDraft = useSearchDraftStore((state) => state.clear);
  const { show } = useToast();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isExpandedByUser, setIsExpandedByUser] = useState(false);
  const [message, setMessage] = useState("");
  /** 중지를 요청하고 서버의 응답을 기다리는 중. 그동안 다시 누르지 못하게 해요 */
  const [isStopping, setIsStopping] = useState(false);
  /** 커서를 입력창으로 옮겨 달라고 요청한 횟수. 값이 바뀔 때마다 한 번씩 옮겨요 */
  const [focusRequestCount, setFocusRequestCount] = useState(0);

  const isExpanded = isChatActive || isExpandedByUser;
  const canSubmit = message.trim().length > 0 && !isAnswerPending;

  useEffect(() => {
    if (focusRequestCount === 0) return;

    focusAtEnd(textareaRef.current);
  }, [focusRequestCount]);

  const requestFocus = () => setFocusRequestCount((prev) => prev + 1);

  // 대화 칸이 맡긴 질문(고쳐 묻기, 접수되지 않은 추천 질문)을 입력창에 채워요. 이미 적던 글이 있으면 지우지 않고 커서만 옮겨요
  useEffect(() => {
    if (draft === null) return;

    setMessage((prev) => (prev.trim() === "" ? draft : prev));
    setFocusRequestCount((prev) => prev + 1);
    clearDraft();
  }, [draft, clearDraft]);

  const collapse = () => setIsExpandedByUser(false);

  // 늘 펼쳐 두는 탐색 화면에서는 접을 것이 없어 바깥 클릭을 보지 않아요
  const { ref: formRef } = useOutsideClick<HTMLFormElement>({
    isEnabled: isExpandedByUser,
    onOutsideClick: collapse,
  });

  const handleExpand = () => {
    if (!isExpanded) {
      captureAnalyticsEvent({ event: "dock_chat_opened", properties: { trigger: "button" } });
    }
    setIsExpandedByUser(true);
    requestFocus();
  };

  const handleReset = () => {
    collapse();
    setMessage("");
  };

  const focusField = useCallback(() => focusAtEnd(textareaRef.current), []);

  // 누른 키가 처리되기 전에 커서가 입력창에 있어야 그 키가 입력창에 들어가요. 펼치는 건 글자가 들어온 뒤예요
  useTypeToStartChat({ onTypeStart: focusField });

  useKeepFieldFocused({ onFocus: focusField });

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    // 접힌 독에 글자가 들어왔다면 화면 아무 데서나 쳐서 연 거예요
    if (!isExpanded) {
      captureAnalyticsEvent({ event: "dock_chat_opened", properties: { trigger: "typing" } });
    }
    setMessage(e.target.value);
    setIsExpandedByUser(true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 접힌 독에는 남겨 둔 글이 보이지 않으므로, 보내거나 지우지 않아요
    if (!isExpanded) {
      if (e.key === "Enter") e.preventDefault();
      return;
    }

    // 글자를 확정하는 Enter에 덜 적은 질문이 나가거나, 조립을 취소하는 Esc에 적던 글이 다 지워지지 않게 해요
    if (isComposingKey(e.nativeEvent)) return;

    if (e.key === "Escape") {
      handleReset();
      return;
    }

    if (e.key !== "Enter" || e.shiftKey) return;

    e.preventDefault(); // "Enter" 입력 시 textarea 기본 동작(줄바꿈) 막기
    e.currentTarget.form?.requestSubmit();
  };

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit || !workspaceId) return;

    const question = message.trim();

    setMessage("");
    // 버튼을 눌러 보냈다면 커서가 버튼에 가 있으므로 이어서 적을 수 있게 되돌려 놔요
    requestFocus();

    const { isAcceptFailed, acceptError } = await sendQuestion({
      workspaceId: Number(workspaceId),
      conversationId,
      content: question,
    });

    if (!isAcceptFailed) return;

    // 접수를 기다리는 동안 새로 적은 글이 있으면 지우지 않고 뒤에 이어 둬요
    setMessage((typed) => (typed.trim() === "" ? question : `${question}\n${typed}`));
    show(getQuestionSendFailureToast(acceptError));
  };

  const handleStop = async () => {
    if (isStopping || !workspaceId) return;

    setIsStopping(true);
    const { isStopFailed } = await stopAnswer({ workspaceId: Number(workspaceId) });
    setIsStopping(false);

    if (isStopFailed) {
      show(TOAST_MESSAGES.ANSWER_STOP_FAILED);
      return;
    }

    // 누른 중지 버튼이 보내기로 바뀌며 사라져요. 커서를 입력창으로 옮겨 바로 다시 물을 수 있게 해요
    requestFocus();
  };

  return {
    formRef,
    textareaRef,
    isExpanded,
    /** 화면(탐색) 때문에 펼쳐 둔 것인지. 사용자가 접은 게 아니라 화면이 바뀌어 접히면 접힘 모션이 없어요 */
    isExpandedByScreen: isChatActive,
    message,
    canSubmit,
    isStreaming,
    isStopping,
    handleExpand,
    handleChange,
    handleKeyDown,
    handleSubmit,
    handleStop,
  };
};

/** 커서를 입력창 맨 끝에 둬요. 값을 코드로 채우면 커서가 맨 앞에 남아, 이어 친 글자가 적던 글 앞에 끼어들어요 */
const focusAtEnd = (field: HTMLTextAreaElement | null) => {
  if (!field) return;

  // 화면 아래에 놓인 독으로 화면이 튀지 않게 해요
  field.focus({ preventScroll: true });
  field.setSelectionRange(field.value.length, field.value.length);
};
