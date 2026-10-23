const { execSync } = require("node:child_process")
const { resolve } = require("node:path")

const { config } = require("dotenv")

const embed = require("../embed/package.json")
const { name, version } = require("../package.json")

const root = resolve(__dirname, "..")
const vsix = `${name}-${version}.vsix`
const run = (command, cwd = root) => execSync(command, { cwd, stdio: "inherit" })

// OVSX_PAT for Open VSX. The VS Code Marketplace uses the Microsoft Entra ID session of `az login`.
config({ path: resolve(root, ".env") })

// A store never takes the same version twice: one that already has it is skipped, so a run that
// failed halfway can simply be run again.
function isOnNpm() {
  try {
    const command = `npm view ${embed.name}@${embed.version} version`
    return execSync(command, { cwd: root, stdio: "pipe" }).toString().trim() === embed.version
  } catch {
    // npm answers 404 for a version it doesn't have.
    return false
  }
}

if (isOnNpm()) console.warn(`${embed.name}@${embed.version} is already on npm, skipped.`)
else run("npm publish", resolve(root, "embed"))

run(`npx vsce package --out ${vsix}`)
run(`npx vsce publish --packagePath ${vsix} --skip-duplicate --azure-credential`)
run(`npx ovsx publish ${vsix} --skip-duplicate`)
