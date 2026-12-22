import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "path";

import { vitePlugin as remix } from "@remix-run/dev";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { defineConfig, loadEnv } from "vite";
import { cjsInterop } from "vite-plugin-cjs-interop";
import { VitePWA } from "vite-plugin-pwa";
import { viteStaticCopy } from "vite-plugin-static-copy";
import svgr from "vite-plugin-svgr";
import tsconfigPaths from "vite-tsconfig-paths";

import { routes } from "./routes";

/** Every locale directory is copied as a static asset, so a new language needs no config edit. */
const localesDirectory = fileURLToPath(new URL("./app/locales", import.meta.url));

const localeStaticCopies = readdirSync(localesDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    src: `app/locales/${entry.name}/translation.json`,
    dest: `locales/${entry.name}`,
  }));

/**
 * Caddy держит idle-соединения к Vite до 30 секунд, а Node по умолчанию закрывает их через 5.
 * Запрос, пришедший в этот промежуток, попадает в уже закрытый сокет: Caddy отвечает 502, модуль
 * не загружается, и Remix показывает «Что-то пошло не так» / перезагружает страницу. Держим
 * соединение живым дольше прокси.
 */
const upstreamKeepAlive = {
  name: "mentingo:upstream-keep-alive",
  configureServer(server: { httpServer?: import("node:http").Server | null }) {
    if (!server.httpServer) return;
    server.httpServer.keepAliveTimeout = 120_000;
    server.httpServer.headersTimeout = 125_000;
  },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      upstreamKeepAlive,
      svgr(),
      cjsInterop({
        dependencies: ["react-use"],
      }),
      remix({
        future: {
          v3_fetcherPersist: true,
          v3_relativeSplatPath: true,
          v3_throwAbortReason: true,
          v3_singleFetch: false,
        },
        ssr: false, // SPA MODE - Might migrate to React Router 7
        routes,
      }),
      viteStaticCopy({
        targets: [
          {
            src: "app/assets/svgs/app-signet-placeholder.svg",
            dest: "",
          },
          ...localeStaticCopies,
          ...(process.env.NODE_ENV === "production"
            ? [
                { src: "app/assets/svgs/app-logo.svg", dest: "app/assets/svgs" },
                {
                  src: "app/assets/svgs/app-logo-placeholder.svg",
                  dest: "app/assets/svgs",
                },
                {
                  src: "app/assets/svgs/app-signet-placeholder.svg",
                  dest: "app/assets/svgs",
                },
                { src: "app/assets/svgs/app-email-logo.svg", dest: "app/assets/svgs" },
                {
                  src: "app/assets/svgs/app-email-border-circle.svg",
                  dest: "app/assets/svgs",
                },
              ]
            : []),
        ],
      }),
      tsconfigPaths(),
      sentryVitePlugin({
        org: env.SENTRY_ORG,
        project: env.SENTRY_PROJECT,
        authToken: env.SENTRY_AUTH_TOKEN,
        sourcemaps: {
          assets: "./build/client/**",
        },
        telemetry: false,
      }),
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: "auto",
        includeAssets: ["app-signet-placeholder.svg"],
        manifest: false,
        devOptions: {
          enabled: true,
          type: "module",
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|svg|webp|woff2?)$/,
              handler: "CacheFirst",
              options: {
                cacheName: "assets-cache",
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
    ssr: {
      noExternal: ["posthog-js", "posthog-js/react", "react-easy-crop"],
    },
    // https://github.com/remix-run/remix/issues/10156
    server: {
      warmup: {
        clientFiles: ["./app/**/*.tsx"],
      },
      proxy: {
        "/api": {
          target: "http://localhost:3000",
          changeOrigin: true,
          ws: true,
        },
      },
    },
    resolve: {
      alias: {
        "~/": path.resolve(__dirname, "./app"),
      },
    },
    build: {
      outDir: "build",
      sourcemap: true,
      rollupOptions: {
        external: ["fsevents"],
        output: {
          manualChunks: (id) => {
            if (id.includes("@remix-run")) {
              return "remix";
            }
          },
        },
      },
      commonjsOptions: {
        transformMixedEsModules: true,
        include: [/node_modules\/posthog-js/, /node_modules\/posthog-js\/react/, /node_modules/],
      },
    },
    optimizeDeps: {
      include: ["@remix-run/react", "crypto-js", "posthog-js", "posthog-js/react"],
      exclude: ["fsevents"],
    },
  };
});
