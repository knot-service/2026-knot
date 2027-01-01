import useRenameRecordingMutation from "@api/mutations/useRenameRecordingMutation";
import TitleEditor from "@composites/TitleEditor";
import useRedirectToLoginOnUnauthorized from "@hooks/domain/auth/useRedirectToLoginOnUnauthorized";

interface RenameRecordingProps {
  workspaceId: number;
  recordingId: number;
  /** 지금 보이는 녹음 제목 */
  title: string;
  isInitiallyOpen?: boolean;
}

/** 녹음 제목을 고치는 연필 버튼. 녹음 문서의 제목 바로 옆에 둬요. 로그인이 풀렸으면 로그인으로 보내요 */
export default function RenameRecording({
  workspaceId,
  recordingId,
  title,
  isInitiallyOpen,
}: RenameRecordingProps) {
  const mutation = useRenameRecordingMutation();
  useRedirectToLoginOnUnauthorized({ error: mutation.error });

  return (
    <TitleEditor
      target="녹음"
      title={title}
      isInitiallyOpen={isInitiallyOpen}
      isSaving={mutation.isPending}
      hasSaveError={mutation.isError}
      onOpen={mutation.reset}
      onSave={({ title: nextTitle, onSaved }) =>
        mutation.mutate(
          { workspaceId, recordingId, title: nextTitle },
          { onSuccess: onSaved },
        )
      }
    />
  );
}
