import styled from "@emotion/styled";
import type { ButtonHTMLAttributes } from "react";

import SpeechBubbleIcon from "@/assets/icons/speechBubble.svg";

interface QuestionCardProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** 누르면 물어볼 질문. 두 줄까지 보여주고 넘치면 줄여요 */
  question: string;
  /** 질문의 종류. 예: `결정 찾기` */
  label: string;
}

/**
 * 누르면 바로 물어볼 수 있는 질문 하나를 보여주는 카드.
 *
 * 놓인 칸의 폭과 높이를 채워, 나란히 두면 높이가 같아요.
 */
export default function QuestionCard({ question, label, ...props }: QuestionCardProps) {
  return (
    <Root type="button" {...props}>
      <Question>
        <SpeechBubbleIcon size={18} aria-hidden="true" />
        <span>{question}</span>
      </Question>
      <Label>{label}</Label>
    </Root>
  );
}

const Root = styled.button`
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5rem; /* 8px */
  width: 100%;
  height: 100%;
  padding: 1rem 1.125rem; /* 16px 18px */
  border: 1px solid transparent;
  border-radius: 1rem; /* 16px */
  background-color: ${({ theme }) => theme.neutral[0]};
  box-shadow: ${({ theme }) => theme.shadow02};
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.neutral[300]};
  }

  &:disabled {
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;

const Question = styled.span`
  display: flex;
  gap: 0.5rem; /* 8px */
  ${({ theme }) => theme.text.label01};
  color: ${({ theme }) => theme.neutral[900]};

  & > svg {
    flex-shrink: 0;
    margin-top: 0.125rem; /* 2px */
    color: ${({ theme }) => theme.neutral[700]};
  }

  & > span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
`;

const Label = styled.span`
  ${({ theme }) => theme.text.caption02};
  color: ${({ theme }) => theme.neutral[600]};
`;
