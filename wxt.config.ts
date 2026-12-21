import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({ plugins: [tailwindcss()] }),
  // Under WSL the browser is on Windows: point WXT_OUT_DIR at a Windows folder and load the extension from there.
  outDir: process.env.WXT_OUT_DIR ?? ".output",
  zip: {
    artifactTemplate: "{{name}}-{{version}}-{{browser}}.zip",
    sourcesTemplate: "{{name}}-{{version}}-sources.zip",
  },
  manifest: ({ browser }) => ({
    name: "Claude Account Switcher",
    version: process.env.EXTENSION_VERSION ?? "0.1.0",
    description: "Keep several claude.ai logins and switch between them in one click.",
    permissions: ["cookies", "storage"],
    host_permissions: ["https://claude.ai/*"],
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "claude-account-switcher@jorrinkievit",
          strict_min_version: "115.0",
          data_collection_permissions: { required: ["none"] },
        },
      },
    }),
  }),
});
