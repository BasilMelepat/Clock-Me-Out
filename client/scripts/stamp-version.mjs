// Writes the version from package.json into the service worker (the app's header badge reads it at build time).
import { readFileSync, writeFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const semver = version.split("+")[0];

const path = new URL("../public/sw.js", import.meta.url);
const before = readFileSync(path, "utf8");
const pattern = /(const VERSION = ')[\d.]+(')/;
if (!pattern.test(before)) throw new Error("stamp-version: pattern not found in sw.js");
const after = before.replace(pattern, `$1${semver}$2`);
if (after !== before) writeFileSync(path, after);
console.log(`stamped v${semver}`);
