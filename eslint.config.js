const js = require("@eslint/js");
const globals = require("globals");

const backendFiles = [
  "*.js",
  "backend/**/*.js",
  "scripts/**/*.js",
];

module.exports = [
  {
    ignores: [
      "node_modules/**",
      "data/**",
    ],
  },
  {
    ...js.configs.recommended,
    files: backendFiles,
    ignores: ["tests/**"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node,
    },
  },
  {
    ...js.configs.recommended,
    files: ["frontend/**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: globals.browser,
    },
  },
  {
    files: ["frontend/data.js"],
    languageOptions: {
      globals: { module: "readonly" },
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
