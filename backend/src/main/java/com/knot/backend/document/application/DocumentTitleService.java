package com.knot.backend.document.application;

import com.knot.backend.document.domain.DocumentErrorCode;
import com.knot.backend.document.domain.DocumentException;
import com.knot.backend.document.domain.model.DocumentTitle;
import com.knot.backend.document.domain.repository.DocumentRepository;
import com.knot.backend.workspace.domain.WorkspaceErrorCode;
import com.knot.backend.workspace.domain.WorkspaceException;
import com.knot.backend.workspace.domain.repository.WorkspaceMemberRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DocumentTitleService {
    private final WorkspaceMemberRepository members;
    private final DocumentRepository documents;

    @Transactional
    public String rename(
            long workspaceId,
            long memberId,
            long documentId,
            String title
    ) {
        if (!members.existsByWorkspaceIdAndMemberId(
                workspaceId,
                memberId
        )) {
            throw new WorkspaceException(WorkspaceErrorCode.WORKSPACE_ACCESS_DENIED);
        }
        String edited = DocumentTitle.edit(title);
        if (!documents.updateTitle(
                workspaceId,
                documentId,
                edited
        )) {
            throw new DocumentException(DocumentErrorCode.DOCUMENT_NOT_FOUND);
        }
        return edited;
    }
}
