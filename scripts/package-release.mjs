import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const run = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const plugin = join("plugins", "codex-token-usage");
const { version } = JSON.parse(await readFile(join(root, plugin, "plugin.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Expected a release version in the plugin manifest");
const release = "v" + version.replace(/\.0$/, "");
const { values } = parseArgs({ options: { platform: { type: "string" } } });
const platforms = values.platform ? [values.platform] : ["macOS", "Windows"];
if (platforms.some(platform => !["macOS", "Windows"].includes(platform))) {
  throw new Error("--platform must be macOS or Windows");
}

const docs = [
  ".agents/plugins/marketplace.json", "README.md", "CHANGELOG.md", "docs/android.md",
  "docs/development.md", "docs/usage.md", "preview.mjs",
];
const runtime = [
  "appearance-client.js", "appearance.mjs", "assets/usage-dark.png", "assets/usage-light.png",
  "dashboard.mjs", "locales.mjs", "panel-client.js", "panel.css", "panel.html",
  "plugin.json", "server.mjs", "thread-index.mjs", "trend-client.js", "usage.mjs",
].map(file => join(plugin, file));

async function packageRelease(platform) {
  const name = "Token-Counter-" + release + "-" + platform;
  const archive = name + ".zip";
  const staging = await mkdtemp(join(tmpdir(), "token-counter-release-"));
  try {
    const files = [...docs, ...runtime].map(file => [file, file]);
    const manifest = join(plugin, "mcp.json");
    if (platform === "macOS") {
      files.push(["install.sh", "install.sh"], [join(plugin, "start.sh"), join(plugin, "start.sh")],
        [manifest, manifest]);
    } else {
      files.push(["install.ps1", "install.ps1"], ["scripts/mcp.windows.json", manifest]);
    }
    for (const [source, target] of files) {
      const destination = join(staging, name, target);
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(join(root, source), destination);
    }
    if (process.platform === "win32") {
      await run("tar.exe", ["-caf", archive, name], { cwd: staging });
      await run("tar.exe", ["-tf", archive], { cwd: staging });
    } else {
      await run("zip", ["-X", "-q", "-r", archive, name], { cwd: staging });
      await run("unzip", ["-tq", archive], { cwd: staging });
    }

    const dist = join(root, "dist");
    await mkdir(dist, { recursive: true });
    const staged = join(staging, archive);
    await copyFile(staged, join(dist, archive));
    const digest = createHash("sha256").update(await readFile(staged)).digest("hex");
    await writeFile(join(dist, archive + ".sha256"), digest + "  " + archive + "\n");
    console.log(join(dist, archive));
    console.log(join(dist, archive + ".sha256"));
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

for (const platform of platforms) await packageRelease(platform);
