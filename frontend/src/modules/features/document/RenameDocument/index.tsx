import useRenameDocumentMutation from "@api/mutations/useRenameDocumentMutation";
import TitleEditor from "@composites/TitleEditor";
import useRedirectToLoginOnUnauthorized from "@hooks/domain/auth/useRedirectToLoginOnUnauthorized";

interface RenameDocumentProps {
  workspaceId: number;
  documentId: number;
  /** 지금 보이는 문서 제목 */
  title: string;
  isInitiallyOpen?: boolean;
}

/** 문서 제목을 고치는 연필 버튼. 문서 보기의 제목 바로 옆에 둬요. 로그인이 풀렸으면 로그인으로 보내요 */
export default function RenameDocument({
  workspaceId,
  documentId,
  title,
  isInitiallyOpen,
}: RenameDocumentProps) {
  const mutation = useRenameDocumentMutation();
  useRedirectToLoginOnUnauthorized({ error: mutation.error });

  return (
    <TitleEditor
      target="문서"
      title={title}
      isInitiallyOpen={isInitiallyOpen}
      isSaving={mutation.isPending}
      hasSaveError={mutation.isError}
      onOpen={mutation.reset}
      onSave={({ title: nextTitle, onSaved }) =>
        mutation.mutate(
          { workspaceId, documentId, title: nextTitle },
          { onSuccess: onSaved },
        )
      }
    />
  );
}
