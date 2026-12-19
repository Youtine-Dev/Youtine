#!/usr/bin/env node
/**
 * 로컬 dev 의 DB SSH 터널 — `npm run dev` 직전(`predev`)에 돈다.
 *
 * 왜: DB 는 인터넷에 열려 있지 않아 로컬은 SSH 터널(`.env.local` 의 DB_HOST=127.0.0.1)로 붙는다.
 * 예전엔 터널을 따로 띄운 창이 맡았는데, PC 를 다시 켜거나 그 창이 닫히면 터널이 사라져
 * `npm run dev` 를 몇 번 다시 해도 DB 가 안 붙었다(사용자 보고 2026-11-18). 그래서 dev 시작이 터널을 챙긴다.
 *
 * 하는 일:
 *  1. 터널 설정(`DB_TUNNEL_SSH`)이 없거나, DB 를 셸 환경변수로 지정했거나, DB_HOST 가 로컬이 아니면 아무것도 안 한다.
 *  2. **감시 프로세스**(dev 와 따로 도는 detached 프로세스)에게 이름 있는 파이프로 설정을 묻는다.
 *     없으면 띄우고, 설정·스크립트 판이 다르면 끄고 다시 띄운다. 감시 프로세스는 ssh 가 끊기면 다시 연다 —
 *     노트북 절전·와이파이 전환에도 dev 를 다시 켤 필요가 없다. dev 를 꺼도 남는다(다음 시작이 바로 붙는다).
 *  3. DB 가 실제로 응답할 때까지(MariaDB 가 먼저 보내는 첫 패킷) 최대 15초 기다린다.
 *     못 붙어도 dev 는 막지 않고 원인 볼 곳만 알린다.
 *
 * 잠금이 PID 파일이 아니라 이름 있는 파이프인 이유: 프로세스가 죽으면 OS 가 바로 풀어 준다. PID 파일은
 * 재부팅 뒤 같은 번호를 다른 프로세스가 받으면 감시 프로세스를 영영 안 띄웠다(적대 검토 확정, 재현).
 *
 * 설정 — 전부 `.env.local`(커밋 안 됨). ⛔ 서버 주소를 이 파일·문서에 쓰지 않는다(AGENTS.md 보안).
 *   DB_HOST=127.0.0.1 · DB_PORT=<로컬 포트>
 *   DB_TUNNEL_SSH=<~/.ssh/config 의 Host 별칭>
 *   DB_TUNNEL_REMOTE=<서버에서 본 DB 주소:포트>
 * ssh 는 키 인증이어야 하고(BatchMode — 비밀번호·패스프레이즈를 물을 창이 없다), 처음 붙는 PC 는
 * `ssh <별칭>` 을 한 번 직접 실행해 호스트 키를 등록해 둔다.
 */

/* eslint-disable no-console -- CLI 스크립트라 콘솔 출력이 곧 결과다 */

import { spawn } from "node:child_process";
import {
  existsSync,
  openSync,
  statSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import nextEnv from "@next/env";

/** 스크립트를 고치면 올린다 — 옛 판으로 도는 감시 프로세스를 새 판으로 갈아 끼운다. */
const VERSION = 2;

// 셸에서 DB 를 지정했으면(예: 미리보기·테스트가 QA DB 를 넘김) 터널을 건드리지 않는다 —
// .env.local 의 운영 터널 설정과 섞이면 다른 포트에 운영 DB 가 열린다(적대 검토 확정).
const shellChoseDb = "DB_HOST" in process.env || "DB_PORT" in process.env;
// Next 와 같은 규칙으로 .env* 를 읽는다(dev = .env.development.local · .env.local …). 이미 있는 값은 덮지 않는다.
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error: console.error });

const { DB_HOST, DB_PORT, DB_TUNNEL_SSH, DB_TUNNEL_REMOTE } = process.env;
const PORT = Number(DB_PORT);
const FINGERPRINT = JSON.stringify([
  VERSION,
  PORT,
  DB_TUNNEL_SSH,
  DB_TUNNEL_REMOTE,
]);
const PIPE =
  process.platform === "win32"
    ? String.raw`\\.\pipe\youtine-db-tunnel`
    : path.join(os.tmpdir(), "youtine-db-tunnel.sock");
const LOG_FILE = path.join(os.tmpdir(), "youtine-db-tunnel.log");
// Git Bash 에서 시작하면 PATH 의 ssh 가 Git 판(MSYS)이라 오류가 로그에 안 남았다 — Windows 는 OS 판을 쓴다.
const WINDOWS_SSH = path.join(
  process.env.SystemRoot ?? String.raw`C:\Windows`,
  "System32",
  "OpenSSH",
  "ssh.exe",
);
const SSH =
  process.platform === "win32" && existsSync(WINDOWS_SSH) ? WINDOWS_SSH : "ssh";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 로컬 포트에 무언가 듣고 있는가(터널이든 다른 무엇이든). 감시 프로세스가 "포트가 쥐어져 있나"를 볼 때 쓴다. */
function listening() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port: PORT });
    socket.setTimeout(1500);
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("timeout", () => (socket.destroy(), resolve(false)));
    socket.once("error", () => resolve(false));
  });
}

/**
 * DB 가 실제로 응답하는가 — MariaDB 는 접속하자마자 서버가 먼저 인사 패킷을 보낸다.
 * 포트만 열려 있고 원격 주소가 틀린 터널은 ssh 가 소켓을 바로 닫아 false 가 된다.
 */
function dbAnswers() {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port: PORT });
    const done = (ok) => (socket.destroy(), resolve(ok));
    socket.setTimeout(3000);
    socket.once("data", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("close", () => resolve(false));
    socket.once("error", () => resolve(false));
  });
}

/** 감시 프로세스에 한 줄 보내고 답을 받는다. 없으면 null. */
function askSupervisor(message) {
  return new Promise((resolve) => {
    const socket = net.connect(PIPE);
    let answer = "";
    socket.setTimeout(1500);
    socket.once("connect", () => socket.end(message));
    socket.on("data", (chunk) => (answer += chunk));
    socket.once("end", () => resolve(answer || null));
    socket.once("timeout", () => (socket.destroy(), resolve(null)));
    socket.once("error", () => resolve(null));
  });
}

/** 잠금(이름 있는 파이프)을 잡는다. 이미 다른 감시 프로세스가 쥐고 있으면 false. */
async function takeLock(server) {
  const listen = () =>
    new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(PIPE, () => resolve(true));
    });
  try {
    return await listen();
  } catch (error) {
    if (error.code !== "EADDRINUSE") throw error;
    // 유닉스 소켓 파일은 프로세스가 죽어도 남는다 — 아무도 답하지 않으면 지우고 다시 잡는다(Windows 파이프는 해당 없음).
    if (process.platform === "win32" || (await askSupervisor("ping")) !== null)
      return false;
    unlinkSync(PIPE);
    return listen();
  }
}

/** 감시 프로세스 본체 — 잠금을 잡고 ssh 를 띄우고, 끊기면 다시 띄운다. 끝나지 않는다. */
async function supervise() {
  let ssh = null;
  const server = net.createServer((socket) => {
    socket.once("data", (message) => {
      if (String(message) === "quit") {
        socket.end("bye", () => {
          ssh?.kill();
          process.exit(0);
        });
        return;
      }
      socket.end(FINGERPRINT);
    });
  });
  if (!(await takeLock(server))) return; // 다른 감시 프로세스가 이미 돈다 — 동시에 두 개가 떠도 하나만 남는다

  const openLog = () => {
    // 1MB 를 넘으면 비우고 새로 쓴다. ssh 오류(stderr)·시작·종료만 남는다.
    try {
      if (statSync(LOG_FILE).size > 1_000_000) writeFileSync(LOG_FILE, "");
    } catch {
      // 아직 없다 — openSync 가 만든다
    }
    return openSync(LOG_FILE, "a");
  };
  // 로그는 ASCII — Windows PowerShell 5 의 Get-Content 가 BOM 없는 UTF-8 한글을 깨뜨린다.
  // ⚠️ ssh 오류에는 서버 주소가 찍힌다 — 읽기만 하고 문서·커밋에 옮기지 않는다.
  const note = (log, text) =>
    writeSync(log, `[${new Date().toISOString()}] ${text}\n`);

  let backoff = 15_000;
  for (;;) {
    // 다른 무언가(예전 방식으로 띄운 창)가 포트를 쥐고 있으면 그게 끝날 때까지 기다린다.
    if (await listening()) {
      await sleep(10_000);
      continue;
    }
    const log = openLog();
    const startedAt = Date.now();
    note(log, `ssh start (v${VERSION})`);
    const code = await new Promise((resolve) => {
      ssh = spawn(
        SSH,
        [
          "-N",
          "-T",
          "-o",
          "BatchMode=yes",
          "-o",
          "ConnectTimeout=10",
          "-o",
          "ServerAliveInterval=15",
          "-o",
          "ServerAliveCountMax=4",
          "-o",
          "ExitOnForwardFailure=yes",
          "-L",
          `127.0.0.1:${PORT}:${DB_TUNNEL_REMOTE}`,
          DB_TUNNEL_SSH,
        ],
        { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
      );
      ssh.stderr.on("data", (chunk) => writeSync(log, chunk));
      ssh.once("exit", (exitCode) => resolve(exitCode));
      ssh.once("error", (error) => resolve(`spawn error: ${error.message}`));
    });
    ssh = null;
    note(log, `ssh exit ${code}`);
    // 오래 버티다 끊겼으면(절전·와이파이) 곧 다시, 바로 죽었으면(인증 실패·네트워크 없음) 점점 길게 —
    // 실패가 계속돼도 운영 sshd 를 몇 초마다 두드리지 않게(최대 5분).
    if (Date.now() - startedAt > 30_000) {
      backoff = 15_000;
      await sleep(3_000);
    } else {
      await sleep(backoff);
      backoff = Math.min(backoff * 2, 300_000);
    }
  }
}

async function main() {
  if (!DB_TUNNEL_SSH || shellChoseDb) return; // 터널을 안 쓰는 환경·셸이 DB 를 정한 실행 — 조용히 넘어간다
  if (DB_HOST !== "127.0.0.1" && DB_HOST !== "localhost") return;
  if (!Number.isInteger(PORT) || PORT <= 0 || !DB_TUNNEL_REMOTE) {
    console.warn(
      "[db-tunnel] DB_PORT·DB_TUNNEL_REMOTE 를 .env.local 에 채워 주세요 — 터널을 건너뜁니다.",
    );
    return;
  }

  let running = await askSupervisor("config");
  if (running !== null && running !== FINGERPRINT) {
    // 설정이나 스크립트가 바뀌었다 — 옛 감시 프로세스를 끄고(ssh 도 같이 끝난다) 새로 띄운다.
    console.log("[db-tunnel] 터널 설정이 바뀌어 다시 엽니다");
    await askSupervisor("quit");
    for (let i = 0; i < 20 && (await askSupervisor("ping")) !== null; i++)
      await sleep(250);
    running = null;
  }
  if (running === FINGERPRINT && (await dbAnswers())) {
    console.log(`[db-tunnel] DB 터널 열려 있음 (127.0.0.1:${PORT})`);
    return;
  }
  if (running === null) {
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--supervise"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      // 레포 폴더를 작업 디렉터리로 쥐고 있으면 그 폴더의 이름 변경·삭제가 막힌다. 설정은 env 로 물려준다.
      cwd: os.tmpdir(),
    }).unref();
  }
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    if (await dbAnswers()) {
      console.log(`[db-tunnel] DB 터널을 열었어요 (127.0.0.1:${PORT})`);
      return;
    }
  }
  // dev 는 막지 않는다 — DB 없이도 화면 작업은 된다.
  console.warn(
    (await listening())
      ? `[db-tunnel] ⚠️ 포트는 열렸지만 DB 가 응답하지 않아요 — DB_TUNNEL_REMOTE 와 서버 DB 상태를 확인하세요.`
      : `[db-tunnel] ⚠️ 15초 안에 DB 터널이 안 열렸어요. 백그라운드에서 계속 다시 시도합니다.\n` +
          `  원인: ${LOG_FILE}\n` +
          `  'Permission denied'·'Host key verification failed' 면 키 인증(패스프레이즈 없는 키 또는 ssh-agent)과 ` +
          `\`ssh ${DB_TUNNEL_SSH}\` 한 번 직접 실행(호스트 키 등록)을 확인하세요.`,
  );
}

if (process.argv.includes("--supervise")) await supervise();
else await main();
