import webpack from "webpack";

import createKnotConfig from "./webpack.config.js";

/**
 * arche(코드가 곧 시안인 디자인 툴) 설정이에요. `pnpm arche`로 띄워요.
 * 시안은 src 아래 `*.draft.tsx`이고, 모든 시안은 arche.preview.tsx의 Provider로 감싸요.
 *
 * @type {import("@vlmbuyd/arche").ArcheConfig}
 */
export default {
  name: "knot",
  drafts: "src",
  // msw 워커(mockServiceWorker.js)를 내보내요
  staticDirs: ["public"],
  previewHead:
    '<link rel="stylesheet" as="style" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />',
  // knot의 로더, 경로 별칭, 환경값을 그대로 써서 시안이 앱과 같은 코드로 그려지게 해요
  webpack: (config, { mode }) => {
    const knot = createKnotConfig({}, { mode });
    const define = knot.plugins.find(
      (plugin) => plugin instanceof webpack.DefinePlugin,
    );

    return {
      ...config,
      module: knot.module,
      resolve: { ...config.resolve, ...knot.resolve },
      plugins: [...(config.plugins ?? []), define],
    };
  },
};
