// Builds the npm package linear-to-code (`npm run build` in embed/, from the repository root): the
// issue webview (dist/webview) and the host answering it in an Electron main process
// (dist/host.cjs). The extension's own builds (webpack.extension.js, webpack.react.js) are untouched.
const path = require("path")

const ForkTsCheckerWebpackPlugin = require("fork-ts-checker-webpack-plugin")
const TsconfigPathsPlugin = require("tsconfig-paths-webpack-plugin")
const webpack = require("webpack")

const react = require("../webpack.react.js")

const root = path.resolve(__dirname, "..")
const dist = path.join(__dirname, "dist")

module.exports = [
  // The extension's webview build reduced to the issue page; the build script type-checks first.
  {
    ...react,
    entry: { issue: react.entry.issue },
    devtool: false,
    cache: false,
    output: { ...react.output, path: path.join(dist, "webview"), clean: true },
    plugins: react.plugins.filter((plugin) => !(plugin instanceof ForkTsCheckerWebpackPlugin)),
  },
  // Not minified, named modules: the consuming app's bundler minifies it.
  {
    mode: "production",
    target: "node22",
    entry: { host: path.join(root, "src/embedded/host.ts") },
    output: { path: dist, filename: "[name].cjs", library: { type: "commonjs2" } },
    optimization: { minimize: false, moduleIds: "named", splitChunks: false },
    devtool: false,
    cache: false,
    resolve: {
      extensions: [".ts", ".tsx", ".js", ".json"],
      plugins: [new TsconfigPathsPlugin({ configFile: path.join(root, "tsconfig.json") })],
    },
    externals: { electron: "commonjs electron" },
    plugins: [new webpack.IgnorePlugin({ resourceRegExp: /\.s?css$/ })],
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: [
            {
              loader: "ts-loader",
              options: { transpileOnly: true, onlyCompileBundledFiles: true },
            },
          ],
        },
      ],
    },
  },
]
