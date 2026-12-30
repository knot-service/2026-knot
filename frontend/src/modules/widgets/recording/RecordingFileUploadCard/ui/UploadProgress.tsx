import styled from "@emotion/styled";

interface UploadProgressProps {
  fileName: string;
  /** 저장소에 올린 비율(0~100) */
  percent: number;
  /** 다 올린 파일을 서버가 확인하는 중인지 */
  isConfirming: boolean;
  onCancel: () => void;
}

/** 올리는 중의 진행. 다 올린 뒤에는 서버가 파일을 확인하는 중이라고 알려요 */
export default function UploadProgress({
  fileName,
  percent,
  isConfirming,
  onCancel,
}: UploadProgressProps) {
  return (
    <Container>
      <Header>
        {/* 비율은 자주 바뀌어, 낭독기에는 단계가 바뀔 때만 읽혀요 */}
        <Title role="status">
          {isConfirming ? "파일을 확인하고 있어요" : "파일을 올리고 있어요"}
        </Title>
        <CancelButton type="button" onClick={onCancel}>
          취소
        </CancelButton>
      </Header>
      <Track
        role="progressbar"
        aria-label="올린 비율"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <Bar style={{ width: `${percent}%` }} />
      </Track>
      <Meta>
        <FileName title={fileName}>{fileName}</FileName>
        <span>{percent}%</span>
      </Meta>
    </Container>
  );
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.625rem; /* 10px */
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem; /* 12px */
`;

const Title = styled.p`
  ${({ theme }) => theme.text.label01};
  color: ${({ theme }) => theme.neutral[900]};
`;

const CancelButton = styled.button`
  ${({ theme }) => theme.text.caption02};
  flex-shrink: 0;
  padding: 0.25rem 0.375rem; /* 4px 6px */
  border-radius: 0.375rem; /* 6px */
  color: ${({ theme }) => theme.neutral[600]};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
  }
`;

const Track = styled.div`
  height: 0.375rem; /* 6px */
  border-radius: 0.1875rem; /* 3px */
  overflow: hidden;
  background-color: ${({ theme }) => theme.neutral[200]};
`;

const Bar = styled.div`
  height: 100%;
  border-radius: inherit;
  background-color: ${({ theme }) => theme.sub.accent[500]};
  transition: width 0.2s ease-out;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const Meta = styled.div`
  ${({ theme }) => theme.text.caption01};
  display: flex;
  justify-content: space-between;
  gap: 0.75rem; /* 12px */
  color: ${({ theme }) => theme.neutral[600]};
  font-variant-numeric: tabular-nums;
`;

const FileName = styled.span`
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;
