import { useEffect, useState, type ReactNode } from "react";
import {
  NavLink,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router";
import Button from "@primitives/ui/Button";
import LoadingIndicator from "@primitives/ui/LoadingIndicator";
import {
  ADMIN_API,
  errorMessage,
  load,
  type Detail,
  type Member,
  type Page,
  type Recording,
  type Workspace,
} from "./api";
import { Console } from "./styles";

const STATUS: Record<string, string> = {
  RECORDING: "녹음 중",
  PAUSED: "일시정지",
  ENDED: "종료",
  PROCESSING: "처리 중",
  TRANSCRIPTION_FAILED: "전사 실패",
  DOCUMENT_FAILED: "문서 생성 실패",
  COMPLETED: "생성 완료",
  NO_CONTENT: "생성할 내용 없음",
  QUEUED: "대기 중",
  RUNNING: "생성 중",
  FAILED: "생성 실패",
  SUCCEEDED: "생성 완료",
  NO_AUDIO: "재생 가능한 음성 없음",
  PREPARING: "음성 준비 중",
};

function Result<T>({
  path,
  children,
}: {
  path: string;
  children: (value: T) => ReactNode;
}) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    load<T>(path, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setData(undefined);
          setError(errorMessage(reason));
        }
      });
    return () => controller.abort();
  }, [path, attempt]);
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible")
        setAttempt((current) => current + 1);
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () =>
      document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, []);
  if (error)
    return (
      <section role="alert">
        <p>{error}</p>
        {error === "로그인이 필요합니다." ? (
          <a
            href={
              (process.env.API_BASE_URL ?? "") + "/oauth2/authorization/github"
            }
            onClick={() => sessionStorage.setItem("knot-admin-login", "1")}
          >
            GitHub으로 로그인
          </a>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAttempt(attempt + 1)}
          >
            다시 확인
          </Button>
        )}
      </section>
    );
  if (!data) return <LoadingIndicator />;
  return children(data);
}

function Listing<T>({
  title,
  path,
  row,
  tabs,
}: {
  title: string;
  path: string;
  row: (item: T) => ReactNode;
  tabs?: ReactNode;
}) {
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get("page") ?? "0");
  const page =
    Number.isSafeInteger(requested) && requested >= 0 ? requested : 0;
  const url = path + (path.includes("?") ? "&" : "?") + "page=" + page;
  return (
    <>
      <h1>{title}</h1>
      {tabs}
      <Result<Page<T>> key={url} path={url}>
        {(data) => (
          <>
            {data.items.length ? (
              <ul>{data.items.map(row)}</ul>
            ) : (
              <p>표시할 항목이 없습니다.</p>
            )}
            <nav aria-label="목록 페이지">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => setParams({ page: String(page - 1) })}
              >
                이전
              </Button>
              <span>{page + 1} 페이지</span>
              <Button
                size="sm"
                variant="outline"
                disabled={!data.hasNext}
                onClick={() => setParams({ page: String(page + 1) })}
              >
                다음
              </Button>
            </nav>
          </>
        )}
      </Result>
    </>
  );
}

function memberRow(m: Member) {
  return (
    <li key={m.memberId}>
      <a href={"/admin/members/" + m.memberId + "/workspaces"}>{m.nickname}</a>
    </li>
  );
}
function workspaceRow(w: Workspace) {
  return (
    <li key={w.workspaceId}>
      <a href={"/admin/workspaces/" + w.workspaceId + "/recordings"}>
        {w.name}
      </a>
    </li>
  );
}
function recordingRow(r: Recording) {
  return (
    <li key={r.recordingId}>
      <a href={"/admin/recordings/" + r.recordingId}>
        {r.title || "녹음 #" + r.recordingId}
      </a>
      <small>
        {r.workspaceName} · {r.nickname} ·{" "}
        {new Date(r.startedAt).toLocaleString("ko-KR")} · {STATUS[r.status]}
      </small>
    </li>
  );
}
function FilteredList({
  kind,
}: {
  kind: "memberWorkspaces" | "memberRecordings" | "workspaceRecordings";
}) {
  const { id } = useParams();
  if (!id || !/^[1-9]\d*$/.test(id))
    return <p>조회 대상을 찾을 수 없습니다.</p>;
  if (kind === "workspaceRecordings")
    return (
      <Listing
        title={"워크스페이스 #" + id + "의 녹음"}
        path={"/recordings?workspaceId=" + id}
        row={recordingRow}
      />
    );
  const base = "/admin/members/" + id;
  const tabs = (
    <nav aria-label="사용자 상세">
      <NavLink to={base + "/workspaces"}>참여 워크스페이스</NavLink>
      <NavLink to={base + "/recordings"}>직접 만든 녹음</NavLink>
    </nav>
  );
  return kind === "memberWorkspaces" ? (
    <Listing
      title={"사용자 #" + id + "의 워크스페이스"}
      tabs={tabs}
      path={"/workspaces?memberId=" + id}
      row={workspaceRow}
    />
  ) : (
    <Listing
      title={"사용자 #" + id + "의 녹음"}
      tabs={tabs}
      path={"/recordings?memberId=" + id}
      row={recordingRow}
    />
  );
}

function RecordingDetail() {
  const [audioError, setAudioError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { id } = useParams();
  if (!id || !/^[1-9]\d*$/.test(id)) return <p>녹음을 찾을 수 없습니다.</p>;
  return (
    <Result<Detail> key={id + ":" + retry} path={"/recordings/" + id}>
      {(d) => (
        <>
          <h1>{d.title || "녹음 #" + d.recordingId}</h1>
          <p>
            <a href={"/admin/workspaces/" + d.workspaceId + "/recordings"}>
              {d.workspaceName}
            </a>{" "}
            ·{" "}
            <a href={"/admin/members/" + d.memberId + "/recordings"}>
              {d.nickname}
            </a>{" "}
            · {new Date(d.startedAt).toLocaleString("ko-KR")}
          </p>
          <section>
            <h2>생성 문서</h2>
            <p>{STATUS[d.documentStatus]}</p>
            {d.documents.map((doc) => (
              <article key={doc.documentId}>
                <h3>{doc.title}</h3>
                <p>{doc.content}</p>
              </article>
            ))}
          </section>
          <section>
            <h2>녹음 요약</h2>
            <article>
              <p>
                {d.summary?.content ??
                  (d.summary ? STATUS[d.summary.status] : "요약 없음")}
              </p>
            </article>
          </section>
          <section>
            <h2>원본 음성</h2>
            {d.audioStatus === "AVAILABLE" ? (
              <audio
                aria-label="원본 음성"
                controls
                onError={() => setAudioError(true)}
                preload="none"
                crossOrigin="use-credentials"
                src={
                  (process.env.API_BASE_URL ?? "") +
                  ADMIN_API +
                  "/recordings/" +
                  id +
                  "/audio"
                }
              />
            ) : (
              <p>{STATUS[d.audioStatus]}</p>
            )}
            {d.audioStatus === "AVAILABLE" && audioError && (
              <div role="alert">
                <p>음성을 재생하지 못했습니다.</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAudioError(false);
                    setRetry((value) => value + 1);
                  }}
                >
                  권한 확인 후 다시 불러오기
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </Result>
  );
}
export default function AdminPage() {
  const { pathname } = useLocation();
  return (
    <Console>
      <header>
        <strong>Knot 운영</strong>
        <nav aria-label="운영 메뉴">
          <NavLink to="/admin/members">사용자</NavLink>
          <NavLink to="/admin/workspaces">워크스페이스</NavLink>
          <NavLink to="/admin/recordings">최근 녹음</NavLink>
        </nav>
      </header>
      <Routes key={pathname}>
        <Route
          path="/admin"
          element={<Listing title="사용자" path="/members" row={memberRow} />}
        />
        <Route
          path="/admin/members"
          element={<Listing title="사용자" path="/members" row={memberRow} />}
        />
        <Route
          path="/admin/workspaces"
          element={
            <Listing
              title="워크스페이스"
              path="/workspaces"
              row={workspaceRow}
            />
          }
        />
        <Route
          path="/admin/recordings"
          element={
            <Listing title="최근 녹음" path="/recordings" row={recordingRow} />
          }
        />
        <Route
          path="/admin/members/:id/workspaces"
          element={<FilteredList kind="memberWorkspaces" />}
        />
        <Route
          path="/admin/members/:id/recordings"
          element={<FilteredList kind="memberRecordings" />}
        />
        <Route
          path="/admin/workspaces/:id/recordings"
          element={<FilteredList kind="workspaceRecordings" />}
        />
        <Route path="/admin/recordings/:id" element={<RecordingDetail />} />
        <Route path="*" element={<p>운영 페이지를 찾을 수 없습니다.</p>} />
      </Routes>
    </Console>
  );
}
