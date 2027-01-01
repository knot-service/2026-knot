import {
  normalizeTitle,
  validateTitle,
} from "@composites/TitleEditor/utils/validateTitle";
import styled from "@emotion/styled";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

interface TitleFormProps {
  /** 창의 이름 (예: `녹음 제목 고치기`) */
  label: string;
  currentTitle: string;
  isSaving: boolean;
  hasSaveError: boolean;
  onSave: (title: string) => void;
  onClose: () => void;
}

/** 제목 고치기 창. 화자 「이름 바꾸기」 창과 같은 모양이에요 */
export default function TitleForm({
  label,
  currentTitle,
  isSaving,
  hasSaveError,
  onSave,
  onClose,
}: TitleFormProps) {
  const headingId = useId();
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(currentTitle);
  const errorMessage = validateTitle(value);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    if (isSaving || errorMessage !== null) return;

    const title = normalizeTitle(value);

    if (title === currentTitle) {
      onClose();
      return;
    }

    onSave(title);
  };

  return (
    <Card role="dialog" aria-labelledby={headingId} onSubmit={handleSubmit}>
      <Header>
        <Heading id={headingId}>{label}</Heading>
        <CloseButton
          type="button"
          aria-label={`${label} 닫기`}
          disabled={isSaving}
          onClick={onClose}
        >
          ×
        </CloseButton>
      </Header>
      <Field>
        <Label htmlFor={inputId}>새 제목</Label>
        <Input
          id={inputId}
          ref={inputRef}
          value={value}
          // 저장하는 동안에도 초점을 잃지 않게 disabled 대신 readOnly로 막아요
          readOnly={isSaving}
          aria-invalid={errorMessage !== null}
          aria-describedby={errorMessage === null ? undefined : errorId}
          onChange={(event) => setValue(event.target.value)}
        />
        {errorMessage !== null && (
          <ErrorText id={errorId}>{errorMessage}</ErrorText>
        )}
      </Field>
      {hasSaveError && (
        <ErrorText role="alert">
          제목을 저장하지 못했어요. 다시 시도해 주세요.
        </ErrorText>
      )}
      <Actions>
        <CancelButton type="button" disabled={isSaving} onClick={onClose}>
          취소
        </CancelButton>
        <SaveButton type="submit" disabled={isSaving || errorMessage !== null}>
          {isSaving ? "저장 중" : "저장"}
        </SaveButton>
      </Actions>
    </Card>
  );
}

const Card = styled.form`
  display: flex;
  flex-direction: column;
  gap: 1.25rem; /* 20px */
  width: 22.5rem; /* 360px */
  max-width: calc(100vw - 2rem);
  padding: 1.5rem; /* 24px */
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 1.25rem; /* 20px */
  background: ${({ theme }) => theme.neutral[0]};
  box-shadow: ${({ theme }) => theme.shadow03};
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem; /* 8px */
`;

const Heading = styled.h3`
  ${({ theme }) => theme.text.heading03};
  color: ${({ theme }) => theme.neutral[900]};
`;

const CloseButton = styled.button`
  flex-shrink: 0;
  width: 2rem; /* 32px */
  height: 2rem; /* 32px */
  font-size: 1.5rem; /* 24px */
  color: ${({ theme }) => theme.neutral[600]};
  cursor: pointer;
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem; /* 8px */
`;

const Label = styled.label`
  ${({ theme }) => theme.text.caption02};
  font-weight: 600;
  color: ${({ theme }) => theme.neutral[600]};
`;

const Input = styled.input`
  width: 100%;
  height: 3.25rem; /* 52px */
  padding: 0 1rem; /* 0 16px */
  border: 1px solid ${({ theme }) => theme.neutral[300]};
  border-radius: 0.875rem; /* 14px */
  background: ${({ theme }) => theme.neutral[100]};
  color: ${({ theme }) => theme.neutral[900]};
  ${({ theme }) => theme.text.caption02};

  &:focus {
    outline: 2px solid ${({ theme }) => theme.neutral[800]};
    outline-offset: -1px;
  }
`;

const ErrorText = styled.p`
  ${({ theme }) => theme.text.caption02};
  color: ${({ theme }) => theme.sub.warning[700]};
`;

const Actions = styled.div`
  display: flex;
  gap: 0.5rem; /* 8px */
`;

const CancelButton = styled.button`
  flex: 1;
  height: 3rem; /* 48px */
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 0.8125rem; /* 13px */
  ${({ theme }) => theme.text.body01};
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const SaveButton = styled(CancelButton)`
  border-color: ${({ theme }) => theme.neutral[800]};
  background: ${({ theme }) => theme.neutral[800]};
  color: ${({ theme }) => theme.neutral[0]};
  font-weight: 600;
`;
