// Runs before `npm start`: installs dependencies on the first run so a fresh
// copy of the project starts with a single command.
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

if (!existsSync("node_modules/.bin/vite") && !existsSync("node_modules/vite")) {
  console.log("Cubist: installing dependencies (first run)...");
  execSync("npm install", { stdio: "inherit" });
}
