import fs from "node:fs";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";

const dir = process.cwd();
const remoteUrl = process.env.SITES_REMOTE_URL;
const token = process.env.SITES_TOKEN;
const branch = process.env.SITES_BRANCH || "main";

if (!remoteUrl || !token) {
  throw new Error("Missing short-lived Sites source credential.");
}

await git.init({ fs, dir, defaultBranch: branch });

const remotes = await git.listRemotes({ fs, dir });
if (remotes.some((remote) => remote.remote === "origin")) {
  await git.deleteRemote({ fs, dir, remote: "origin" });
}
await git.addRemote({ fs, dir, remote: "origin", url: remoteUrl });

const matrix = await git.statusMatrix({ fs, dir });
for (const [filepath, head, workdir, stage] of matrix) {
  if (workdir === 0 && (head !== 0 || stage !== 0)) {
    await git.remove({ fs, dir, filepath });
  } else if (workdir !== stage) {
    await git.add({ fs, dir, filepath });
  }
}

let commitSha;
try {
  commitSha = await git.commit({
    fs,
    dir,
    message: "Build TFDA nutrition formula guide",
    author: { name: "Codex", email: "codex@openai.com" },
  });
} catch (error) {
  if (!String(error).includes("No changes")) throw error;
  commitSha = await git.resolveRef({ fs, dir, ref: "HEAD" });
}

await git.push({
  fs,
  http,
  dir,
  remote: "origin",
  ref: branch,
  remoteRef: branch,
  force: true,
  headers: { Authorization: `Bearer ${token}` },
});

process.stdout.write(`${commitSha}\n`);
