// 운영 화면에서는 회원용 분석 및 세션 리플레이 SDK를 초기화하지 않는다.
const path = window.location.pathname;
if (/^\/admin(?:\/|$)/.test(path)) {
  sessionStorage.removeItem("knot-admin-login");
  void import("./pages/admin/mount");
} else if (
  ["/", "/workspace"].includes(path) &&
  sessionStorage.getItem("knot-admin-login") === "1"
) {
  sessionStorage.removeItem("knot-admin-login");
  window.location.replace("/admin");
} else {
  void import("./index");
}
