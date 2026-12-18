import path from "path";
import webpack from "webpack";
import HtmlWebpackPlugin from "html-webpack-plugin";

import createKnotConfig from "../../webpack.config.js";

const __dirname = import.meta.dirname;
const frontendRoot = path.resolve(__dirname, "../..");
const archeRoot = path.resolve(__dirname, "..");

/**
 * 에이전트 대화와 빌드 알림을 맡는 arche 서버예요. TypeScript 그대로라 Node가 타입을 지우고 실행해요.
 * Node 22.18보다 오래된 버전이면 불러오지 못하고, 그때는 채팅 없이 시안만 띄워요.
 */
const archeServer = await import("../server/index.ts").catch((error) => {
  console.warn(
    "[arche] 에이전트 연결을 켜지 못했어요. Node 22.18 이상에서 채팅을 쓸 수 있어요.\n",
    error instanceof Error ? error.message : error,
  );

  return null;
});

/**
 * arche 개발 서버예요. 한 서버에서 두 화면을 내요.
 *
 * - shell(`/`): arche 화면이에요. knot 코드를 import하지 않고, emotion과 소스 위치 표시 없이 빌드해요.
 * - frame(`/frame.html`): knot 컴포넌트를 그리는 화면이에요. knot 앱의 webpack 규칙과 별칭을 그대로 써서
 *   앱과 같은 코드가 같은 방식으로 빌드돼요.
 */
export default (env, argv) => {
  const mode = argv.mode ?? "development";
  const isDev = mode === "development";
  // knot 설정을 개발 모드로 불러 같은 로더, 별칭, 환경값(mock 켜짐)을 받아요
  const knot = createKnotConfig(env, { ...argv, mode });
  const [knotScriptRule, ...knotOtherRules] = knot.module.rules;
  const knotDefine = knot.plugins.find(
    (plugin) => plugin instanceof webpack.DefinePlugin,
  );

  const shellScriptRule = {
    test: /\.(ts|tsx)$/,
    include: path.join(archeRoot, "shell"),
    use: {
      loader: "babel-loader",
      options: {
        presets: [
          "@babel/preset-env",
          ["@babel/preset-react", { runtime: "automatic", development: isDev }],
          "@babel/preset-typescript",
        ],
      },
    },
  };

  return {
    mode,
    entry: {
      shell: path.join(archeRoot, "shell/index.tsx"),
      frame: path.join(archeRoot, "frame/index.tsx"),
    },
    devtool: isDev ? "eval-source-map" : false,
    output: {
      filename: "[name].js",
      path: path.join(frontendRoot, "dist-arche"),
      publicPath: "/",
      clean: true,
    },
    module: {
      ...knot.module,
      rules: [
        shellScriptRule,
        {
          ...knotScriptRule,
          exclude: [/node_modules/, path.join(archeRoot, "shell")],
        },
        ...knotOtherRules,
      ],
    },
    resolve: {
      ...knot.resolve,
      alias: { ...knot.resolve.alias, "@arche": archeRoot },
    },
    plugins: [
      knotDefine,
      new HtmlWebpackPlugin({
        template: path.join(archeRoot, "shell/index.html"),
        filename: "index.html",
        chunks: ["shell"],
      }),
      new HtmlWebpackPlugin({
        template: path.join(archeRoot, "frame/index.html"),
        filename: "frame.html",
        chunks: ["frame"],
      }),
    ].filter(Boolean),
    devServer: {
      static: [
        // frame마다 msw 워커를 켜요. 워커 파일은 knot 앱과 같은 것을 써요
        { directory: path.join(frontendRoot, "public") },
        { directory: path.join(archeRoot, "shell/brand"), publicPath: "/" },
      ],
      port: Number(process.env.ARCHE_PORT ?? 3600),
      // 에이전트가 이 컴퓨터의 파일을 바꾸므로 다른 기기에서 열지 못하게 이 컴퓨터에서만 들어요
      host: "localhost",
      hot: false,
      // 페이지 전체를 다시 불러오면 캔버스 위치와 대화가 끊겨요. arche 서버가 빌드를 알리면
      // shell이 바뀐 프레임만 다시 그려요. 서버를 못 켰을 때만 개발 서버가 페이지를 다시 불러요
      liveReload: archeServer === null,
      client: archeServer
        ? false
        : { overlay: { errors: true, warnings: false } },
      open: false,
      setupMiddlewares: (middlewares, devServer) =>
        archeServer
          ? archeServer.attachArche(middlewares, devServer, {
              frontendRoot,
              archeRoot,
            })
          : middlewares,
    },
  };
};
