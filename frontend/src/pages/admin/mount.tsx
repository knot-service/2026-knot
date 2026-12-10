import { ThemeProvider } from "@emotion/react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { GlobalStyle, theme } from "@provider/themeProvider";
import AdminPage from ".";

document.title = "Knot 관리자 페이지";
window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={theme}>
    <GlobalStyle />
    <BrowserRouter>
      <AdminPage />
    </BrowserRouter>
  </ThemeProvider>,
);
