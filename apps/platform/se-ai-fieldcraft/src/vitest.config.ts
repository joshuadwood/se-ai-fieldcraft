import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["ui/**/*.test.ts", "api/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["ui/lib/**/*.ts", "api/**/*.function.ts"],
    },
  },
});
