import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Claude Account Switcher",
    description: "Keep several claude.ai logins and switch between them in one click.",
    permissions: ["cookies", "storage"],
    host_permissions: ["https://claude.ai/*"],
  },
});
