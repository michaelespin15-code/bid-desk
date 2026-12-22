import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const git = (repo: string, ...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();

// the held set is worth something only the first time, from committed code
export function refuseHeld(repo: string, frozen: string | undefined): void {
  const results = join(repo, "eval/results/held");
  if (existsSync(results)) throw new Error("held results already exist: the held set is run once");
  if (!frozen) throw new Error("the held set needs --frozen <commit>");
  const head = git(repo, "rev-parse", "HEAD");
  if (frozen.length < 7 || !head.startsWith(frozen)) throw new Error(`--frozen ${frozen} is not HEAD (${head.slice(0, 7)})`);
  if (git(repo, "status", "--porcelain")) throw new Error("the tree is not clean: commit before the held run");
}
