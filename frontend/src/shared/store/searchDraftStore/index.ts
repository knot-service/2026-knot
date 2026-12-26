import { create } from "zustand";

interface SearchDraftState {
  /** 독 입력창에 채워 달라고 맡긴 질문. 독이 가져가면 `null`로 돌아가요 */
  draft: string | null;

  /** 질문을 독 입력창에 채워 달라고 맡겨요 */
  fill: (draft: string) => void;

  /** 맡긴 질문을 독이 가져간 뒤 비워요 */
  clear: () => void;
}

/**
 * 대화 칸에서 독 입력창으로 질문을 옮길 때 거치는 전역 저장소.
 *
 * 답변에 실패해 질문을 고쳐 묻거나 추천 질문이 접수되지 않으면 그 질문을 입력창에 돌려줘야 하는데,
 * 입력창의 글은 독이 들고 있고 대화 칸은 다른 구획이라 한곳을 거쳐 넘겨요.
 */
export const useSearchDraftStore = create<SearchDraftState>((set) => ({
  draft: null,
  fill: (draft) => set({ draft }),
  clear: () => set({ draft: null }),
}));
