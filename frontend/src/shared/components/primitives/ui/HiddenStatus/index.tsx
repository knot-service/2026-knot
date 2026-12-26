import styled from "@emotion/styled";

interface HiddenStatusProps {
  /** 낭독기에 읽어 줄 문구. 읽을 것이 없으면 빈 글로 둬요 */
  message: string;
}

/**
 * 화면에는 보이지 않고, 문구가 바뀌면 낭독기가 하던 말을 마친 뒤 읽어 주는 상태 문구.
 *
 * 낭독기는 이미 있던 자리의 글이 바뀔 때 읽어요. 알릴 일이 생겼을 때 그리지 말고, 빈 문구로 미리 두고 문구만 바꿔요.
 */
export default function HiddenStatus({ message }: HiddenStatusProps) {
  return <Status role="status">{message}</Status>;
}

const Status = styled.span`
  position: absolute;
  /* 자리를 정하지 않으면 긴 본문의 맨 아래에 놓여, 스크롤되는 본문 밖까지 화면이 길어져요 */
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;
