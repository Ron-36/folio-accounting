module.exports = require("next/jest").default({ dir: "./" })({
  testEnvironment: "jsdom",
  roots: ["<rootDir>/app"],
});
