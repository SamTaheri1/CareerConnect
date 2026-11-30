const js = require("@eslint/js");
const globals = require("globals");

const backendFiles = [
  "*.js",
  "ai/**/*.js",
  "auth/**/*.js",
  "scripts/**/*.js",
];

module.exports = [
  {
    ignores: [
      "node_modules/**",
      "assets/**",
      "data/**",
    ],
  },
  {
    ...js.configs.recommended,
    files: backendFiles,
    ignores: ["app.js", "data.js", "theme.js", "tests/**"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node,
    },
  },
  {
    ...js.configs.recommended,
    files: ["app.js", "data.js", "theme.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: {
        ...globals.browser,
        module: "readonly",
      },
    },
  },
  {
    ...js.configs.recommended,
    files: ["tests/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
];
