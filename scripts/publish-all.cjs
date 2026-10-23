const { execSync } = require("node:child_process")
const { resolve } = require("node:path")

const { config } = require("dotenv")

const embed = require("../embed/package.json")
const { name, version } = require("../package.json")

const root = resolve(__dirname, "..")
const vsix = `${name}-${version}.vsix`
const run = (command, cwd = root) => execSync(command, { cwd, stdio: "inherit" })
const output = (command) => {
  try {
    return execSync(command, { cwd: root, stdio: "pipe" }).toString().trim()
  } catch {
    return undefined
  }
}

// OVSX_PAT for Open VSX. The VS Code Marketplace uses the Microsoft Entra ID session of `az login`.
config({ path: resolve(root, ".env") })

// A store never takes the same version twice: one that already has it is skipped, so a run that
// failed halfway can simply be run again. npm answers 404 for a version it doesn't have.
const onNpm = output(`npm view ${embed.name}@${embed.version} version`) === embed.version
// The version just published is npm's default install, even when an older one holds `latest`.
const isLatest = output(`npm view ${embed.name} dist-tags.latest`) === embed.version

// Sign in first, so the build and the uploads then run unattended.
if (!(onNpm && isLatest) && output("npm whoami") === undefined) run("npm login")
if (output("az account show") === undefined) run("az login")

if (onNpm) console.warn(`${embed.name}@${embed.version} is already on npm, skipped.`)
else run("npm publish --tag latest", resolve(root, "embed"))
if (onNpm && !isLatest) run(`npm dist-tag add ${embed.name}@${embed.version} latest`)

run(`npx vsce package --out ${vsix}`)
run(`npx vsce publish --packagePath ${vsix} --skip-duplicate --azure-credential`)
run(`npx ovsx publish ${vsix} --skip-duplicate`)
