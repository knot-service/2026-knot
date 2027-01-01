import EditIcon from "@/assets/icons/edit.svg";
import Popover from "@composites/Popover";
import styled from "@emotion/styled";

import TitleForm from "./ui/TitleForm";

interface SaveTitleParams {
  /** 공백을 정리한 새 제목 */
  title: string;
  /** 저장에 성공했을 때 부르면 창이 닫혀요 */
  onSaved: () => void;
}

interface TitleEditorProps {
  /** 무엇의 제목인지. 버튼과 창의 이름에 써요 (예: `녹음`, `문서`) */
  target: string;
  /** 지금 제목. 창을 열면 입력란에 채워져요 */
  title: string;
  isSaving: boolean;
  hasSaveError: boolean;
  /** 창을 열 때마다 불러요. 앞서 실패한 표시를 지울 때 써요 */
  onOpen: () => void;
  onSave: (params: SaveTitleParams) => void;
  isInitiallyOpen?: boolean;
}

/**
 * 제목 옆의 연필 버튼과, 누르면 열리는 제목 고치기 창(TITLE-R1, TITLE-R2).
 *
 * 저장은 쓰는 쪽이 하고, 저장하는 동안에는 창이 닫히지 않아요.
 * 실패하면 창과 입력한 제목을 그대로 두어 다시 저장할 수 있고, 제목이 그대로면 요청 없이 닫아요(TITLE-R5).
 */
export default function TitleEditor({
  target,
  title,
  isSaving,
  hasSaveError,
  onOpen,
  onSave,
  isInitiallyOpen = false,
}: TitleEditorProps) {
  const label = `${target} 제목 고치기`;

  return (
    <Popover
      placement="bottom-start"
      openOn="click"
      isInitiallyOpen={isInitiallyOpen}
      isDismissible={!isSaving}
      onOpen={onOpen}
      content={({ close }) => (
        <TitleForm
          label={label}
          currentTitle={title}
          isSaving={isSaving}
          hasSaveError={hasSaveError}
          onClose={close}
          onSave={(nextTitle) => onSave({ title: nextTitle, onSaved: close })}
        />
      )}
    >
      {(triggerProps) => (
        <EditButton type="button" {...triggerProps} aria-label={label}>
          <EditIcon aria-hidden />
        </EditButton>
      )}
    </Popover>
  );
}

const EditButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2rem; /* 32px */
  height: 2rem; /* 32px */
  border-radius: 0.5rem; /* 8px */
  color: ${({ theme }) => theme.neutral[500]};
  cursor: pointer;

  &:hover,
  &[aria-expanded="true"] {
    background: ${({ theme }) => theme.neutral[100]};
    color: ${({ theme }) => theme.neutral[800]};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;
