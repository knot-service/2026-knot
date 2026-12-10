import { useEffect, useState, type ReactNode } from "react";
import {
  NavLink,
  Link,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router";
import ChevronDown from "@/assets/icons/chevronDown.svg";
import ChevronRight from "@/assets/icons/chevronRight.svg";
import LogoMark from "@/assets/logos/logoMark.svg";
import Button from "@primitives/ui/Button";
import LoadingIndicator from "@primitives/ui/LoadingIndicator";
import {
  ADMIN_API,
  MEMBER_SORTS,
  errorMessage,
  load,
  type Detail,
  type Member,
  type MemberSort,
  type Page,
  type Recording,
  type SortDirection,
  type Workspace,
  type WorkspaceMember,
} from "./api";
import {
  AudioPanel,
  Brand,
  Console,
  Content,
  DetailInfo,
  Disclosure,
  Header,
  OwnerBadge,
  Pagination,
  Panel,
  RecordingList,
  SortButton,
  TableFrame,
  Tabs,
} from "./styles";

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

const DATE_TIME = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  hourCycle: "h23",
  timeZone: "Asia/Seoul",
});

function DateTime({ at }: { at: string | null }) {
  return at ? <time dateTime={at}>{DATE_TIME.format(new Date(at))}</time> : "—";
}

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
      <Panel role="alert">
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
      </Panel>
    );
  if (!data) return <LoadingIndicator />;
  return children(data);
}

function Listing<T>({
  path,
  row,
  headings,
  label,
}: {
  path: string;
  row: (item: T) => ReactNode;
  headings?: ReactNode;
  label: string;
}) {
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get("page") ?? "0");
  const page =
    Number.isSafeInteger(requested) && requested >= 0 ? requested : 0;
  const url = path + (path.includes("?") ? "&" : "?") + "page=" + page;
  const goToPage = (nextPage: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next);
  };
  return (
    <Result<Page<T>> key={url} path={url}>
      {(data) => (
        <>
          {headings ? (
            <TableFrame tabIndex={0} role="region" aria-label={label}>
              <table aria-label={label}>
                <thead>
                  <tr>{headings}</tr>
                </thead>
                <tbody>{data.items.map(row)}</tbody>
              </table>
              {!data.items.length && <p>표시할 항목이 없습니다.</p>}
            </TableFrame>
          ) : data.items.length ? (
            <RecordingList aria-label={label}>
              {data.items.map(row)}
            </RecordingList>
          ) : (
            <Panel>표시할 항목이 없습니다.</Panel>
          )}
          {(page > 0 || data.hasNext) && (
            <Pagination aria-label="목록 페이지">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => goToPage(page - 1)}
              >
                이전
              </Button>
              <span>{page + 1} 페이지</span>
              <Button
                size="sm"
                variant="outline"
                disabled={!data.hasNext}
                onClick={() => goToPage(page + 1)}
              >
                다음
              </Button>
            </Pagination>
          )}
        </>
      )}
    </Result>
  );
}

function memberRow(m: Member) {
  return (
    <tr key={m.memberId}>
      <th scope="row">
        <Link to={"/admin/members/" + m.memberId + "/workspaces"}>
          {m.nickname}
        </Link>
      </th>
      <td>{m.recordingCount}</td>
      <td>{m.workspaceCount}</td>
      <td>
        <DateTime at={m.latestRecordingSavedAt} />
      </td>
    </tr>
  );
}

function Members() {
  const [params, setParams] = useSearchParams();
  const sort =
    MEMBER_SORTS.find((column) => column === params.get("sort")) ?? "name";
  const direction: SortDirection =
    params.get("direction") === "desc" ? "desc" : "asc";
  function changeSort(nextSort: MemberSort) {
    const nextDirection =
      sort === nextSort
        ? direction === "asc"
          ? "desc"
          : "asc"
        : nextSort === "name"
          ? "asc"
          : "desc";
    setParams({ sort: nextSort, direction: nextDirection });
  }
  function sortHeading(column: MemberSort, label: string) {
    const isSorted = sort === column;
    return (
      <th
        scope="col"
        aria-sort={
          isSorted
            ? direction === "asc"
              ? "ascending"
              : "descending"
            : undefined
        }
      >
        <SortButton onClick={() => changeSort(column)}>
          {label}
          <span aria-hidden="true">
            {isSorted ? (direction === "asc" ? "↑" : "↓") : "↕"}
          </span>
        </SortButton>
      </th>
    );
  }
  return (
    <>
      <h1>사용자</h1>
      <Listing
        label="사용자 목록"
        path={`/members?sort=${sort}&direction=${direction}`}
        row={memberRow}
        headings={
          <>
            {sortHeading("name", "이름")}
            {sortHeading("recordingCount", "녹음 수")}
            {sortHeading("workspaceCount", "워크스페이스 수")}
            {sortHeading("recentRecording", "최근 녹음 저장 시각")}
          </>
        }
      />
    </>
  );
}

function workspaceRow(w: Workspace) {
  return (
    <tr key={w.workspaceId}>
      <th scope="row">
        <Link to={"/admin/workspaces/" + w.workspaceId}>{w.name}</Link>
      </th>
      <td>{w.memberCount}</td>
      <td>
        <DateTime at={w.latestRecordingSavedAt} />
      </td>
    </tr>
  );
}

function Workspaces({ path = "/workspaces" }: { path?: string }) {
  return (
    <Listing
      label="워크스페이스 목록"
      path={path}
      row={workspaceRow}
      headings={
        <>
          <th scope="col">이름</th>
          <th scope="col">사용자 수</th>
          <th scope="col">최근 녹음 저장 시각</th>
        </>
      }
    />
  );
}

function workspaceMemberRow({ memberId, nickname, role }: WorkspaceMember) {
  return (
    <tr key={memberId}>
      <th scope="row">
        <Link to={"/admin/members/" + memberId + "/workspaces"}>
          {nickname}
        </Link>
      </th>
      <td>
        {role === "OWNER" ? (
          <OwnerBadge>
            <span aria-hidden="true">♛</span> 오너
          </OwnerBadge>
        ) : (
          "멤버"
        )}
      </td>
    </tr>
  );
}

function WorkspaceDetail({ view }: { view: "members" | "recordings" }) {
  const { id } = useParams();
  if (!id || !/^[1-9]\d*$/.test(id))
    return <Panel>조회 대상을 찾을 수 없습니다.</Panel>;
  const base = "/admin/workspaces/" + id;
  return (
    <Result<Workspace> key={id} path={"/workspaces/" + id}>
      {(workspace) => (
        <>
          <Link className="back-link" to="/admin/workspaces">
            워크스페이스
          </Link>
          <h1>{workspace.name}</h1>
          <Tabs aria-label="워크스페이스 상세">
            <NavLink end to={base}>
              멤버
            </NavLink>
            <NavLink to={base + "/recordings"}>녹음</NavLink>
          </Tabs>
          {view === "members" ? (
            <Listing
              label="워크스페이스 멤버"
              path={"/workspaces/" + id + "/members"}
              row={workspaceMemberRow}
              headings={
                <>
                  <th scope="col">이름</th>
                  <th scope="col">역할</th>
                </>
              }
            />
          ) : (
            <Listing
              label="워크스페이스 녹음 목록"
              path={"/recordings?workspaceId=" + id}
              row={recordingRow}
            />
          )}
        </>
      )}
    </Result>
  );
}

function recordingRow(r: Recording) {
  return (
    <li key={r.recordingId}>
      <Link to={"/admin/recordings/" + r.recordingId}>
        <div>
          <strong>{r.title || "녹음 #" + r.recordingId}</strong>
          <small>
            {r.workspaceName} · {r.nickname} · <DateTime at={r.startedAt} /> ·{" "}
            {STATUS[r.status] ?? r.status}
          </small>
        </div>
        <ChevronRight aria-hidden="true" />
      </Link>
    </li>
  );
}
function FilteredList({
  kind,
}: {
  kind: "memberWorkspaces" | "memberRecordings";
}) {
  const { id } = useParams();
  if (!id || !/^[1-9]\d*$/.test(id))
    return <p>조회 대상을 찾을 수 없습니다.</p>;
  const base = "/admin/members/" + id;
  return (
    <>
      <Link className="back-link" to="/admin/members">
        사용자
      </Link>
      <h1>{"사용자 #" + id}</h1>
      <Tabs aria-label="사용자 상세">
        <NavLink to={base + "/workspaces"}>참여 워크스페이스</NavLink>
        <NavLink to={base + "/recordings"}>직접 만든 녹음</NavLink>
      </Tabs>
      {kind === "memberWorkspaces" ? (
        <Workspaces path={"/workspaces?memberId=" + id} />
      ) : (
        <Listing
          label="사용자 녹음 목록"
          path={"/recordings?memberId=" + id}
          row={recordingRow}
        />
      )}
    </>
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
          <Link className="back-link" to="/admin/recordings">
            녹음 목록
          </Link>
          <h1>{d.title || "녹음 #" + d.recordingId}</h1>
          <DetailInfo>
            <div>
              <dt>워크스페이스</dt>
              <dd>
                <Link to={"/admin/workspaces/" + d.workspaceId}>
                  {d.workspaceName}
                </Link>
              </dd>
            </div>
            <div>
              <dt>녹음한 사용자</dt>
              <dd>
                <Link to={"/admin/members/" + d.memberId + "/recordings"}>
                  {d.nickname}
                </Link>
              </dd>
            </div>
            <div>
              <dt>녹음 시작</dt>
              <dd>
                <DateTime at={d.startedAt} />
              </dd>
            </div>
          </DetailInfo>
          <AudioPanel aria-labelledby="admin-audio-title">
            <h2 id="admin-audio-title">원본 음성 재생</h2>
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
          </AudioPanel>
          <Disclosure>
            <summary>
              요약 <ChevronDown aria-hidden="true" />
            </summary>
            <div>
              <p>
                {d.summary?.content ??
                  (d.summary
                    ? (STATUS[d.summary.status] ?? d.summary.status)
                    : "요약 없음")}
              </p>
            </div>
          </Disclosure>
          <Disclosure>
            <summary>
              문서 <ChevronDown aria-hidden="true" />
            </summary>
            <div>
              <p className="status">
                {STATUS[d.documentStatus] ?? d.documentStatus}
              </p>
              {d.documents.map((doc) => (
                <article key={doc.documentId}>
                  <h2>{doc.title}</h2>
                  <p>{doc.content}</p>
                </article>
              ))}
            </div>
          </Disclosure>
        </>
      )}
    </Result>
  );
}
/** 운영자가 사용자, 워크스페이스와 녹음 결과를 조회하는 콘솔. */
export default function AdminPage() {
  const { pathname } = useLocation();
  return (
    <Console>
      <Header>
        <div>
          <Brand to="/admin">
            <LogoMark aria-hidden="true" />
            <span>Knot 관리자 페이지</span>
          </Brand>
        </div>
      </Header>
      <Content>
        <Tabs aria-label="관리자 메뉴">
          <Link
            to="/admin/members"
            aria-current={
              pathname === "/admin" || pathname.startsWith("/admin/members")
                ? "page"
                : undefined
            }
          >
            사용자
          </Link>
          <NavLink to="/admin/workspaces">워크스페이스</NavLink>
          <NavLink to="/admin/recordings">녹음</NavLink>
        </Tabs>
        <Routes key={pathname}>
          <Route path="/admin" element={<Members />} />
          <Route path="/admin/members" element={<Members />} />
          <Route
            path="/admin/workspaces"
            element={
              <>
                <h1>워크스페이스</h1>
                <Workspaces />
              </>
            }
          />
          <Route
            path="/admin/recordings"
            element={
              <>
                <h1>녹음</h1>
                <Listing
                  label="녹음 목록"
                  path="/recordings"
                  row={recordingRow}
                />
              </>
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
            path="/admin/workspaces/:id"
            element={<WorkspaceDetail view="members" />}
          />
          <Route
            path="/admin/workspaces/:id/recordings"
            element={<WorkspaceDetail view="recordings" />}
          />
          <Route path="/admin/recordings/:id" element={<RecordingDetail />} />
          <Route
            path="*"
            element={<Panel>관리자 페이지를 찾을 수 없습니다.</Panel>}
          />
        </Routes>
      </Content>
    </Console>
  );
}
