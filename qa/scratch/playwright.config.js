// @ts-check
const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  // Real Razorpay order-creation round trip from scheduling-service takes
  // ~20-30s in this environment (confirmed via direct timed fetch, not a
  // bug) - global timeout padded well past that.
  timeout: 60000,
  expect: { timeout: 60000 },
  reporter: [["list"]],
  use: {
    viewport: { width: 1440, height: 900 },
    actionTimeout: 60000,
    screenshot: "only-on-failure",
    permissions: ["camera", "microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
});
