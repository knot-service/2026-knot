import styled from "@emotion/styled";
import type { ReactNode } from "react";

import AlertIcon from "@/assets/icons/alert.svg";

interface NoticeLayoutProps {
  title: string;
  description: string;
  /** 오른쪽 아래에 놓을 버튼 */
  actions: ReactNode;
}

/** 실패와 거절이 함께 쓰는 안내 모양. 뜨는 즉시 낭독기가 읽어요 */
export default function NoticeLayout({
  title,
  description,
  actions,
}: NoticeLayoutProps) {
  return (
    <Container>
      <Message role="alert">
        <Title>
          <AlertIcon size={18} />
          {title}
        </Title>
        <Description>{description}</Description>
      </Message>
      <Actions>{actions}</Actions>
    </Container>
  );
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.875rem; /* 14px */
`;

const Message = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem; /* 4px */
`;

const Title = styled.p`
  ${({ theme }) => theme.text.label01};
  display: flex;
  align-items: center;
  gap: 0.375rem; /* 6px */
  color: ${({ theme }) => theme.neutral[900]};

  & > svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.sub.warning[600]};
  }
`;

const Description = styled.p`
  ${({ theme }) => theme.text.caption01};
  color: ${({ theme }) => theme.neutral[600]};
  white-space: pre-line;
  word-break: keep-all; /* 한글 어절 중간에서 줄이 끊기지 않게 해요 */
  overflow-wrap: anywhere;
`;

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem; /* 8px */
`;
