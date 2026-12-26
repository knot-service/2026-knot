import styled from "@emotion/styled";
import { DOCK_GROWTH } from "@primitives/layout/DockColumn";

import ChevronDownIcon from "@/assets/icons/chevronDown.svg";

interface JumpToLatestButtonProps {
  onClick: () => void;
}

/**
 * 마지막 답변의 끝이 화면 아래에 있을 때 독 위에 떠 있는 버튼.
 */
export default function JumpToLatestButton({ onClick }: JumpToLatestButtonProps) {
  return (
    <Slot>
      <Button type="button" onClick={onClick}>
        최신 답변으로 이동
        <ChevronDownIcon size={12} aria-hidden="true" />
      </Button>
    </Slot>
  );
}

/** 높이를 차지하지 않아 버튼이 나타나고 사라져도 대화가 밀리지 않아요 */
const Slot = styled.div`
  position: sticky;
  bottom: calc(6.5rem + ${DOCK_GROWTH}); /* 104px, 독(28px + 60px) 위 16px */
  display: flex;
  align-items: flex-end;
  justify-content: center;
  height: 0;
  margin-top: -3rem; /* 앞 턴과의 간격 48px을 지워요 */
  pointer-events: none;
`;

const Button = styled.button`
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.375rem; /* 6px */
  height: 2.25rem; /* 36px */
  padding: 0 0.875rem; /* 14px */
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 6.25rem; /* 100px */
  background-color: ${({ theme }) => theme.neutral[0]};
  box-shadow: ${({ theme }) => theme.shadow02};
  color: ${({ theme }) => theme.neutral[700]};
  white-space: nowrap;
  ${({ theme }) => theme.text.caption02};
  pointer-events: auto;

  &:hover {
    border-color: ${({ theme }) => theme.neutral[300]};
    color: ${({ theme }) => theme.neutral[900]};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;
