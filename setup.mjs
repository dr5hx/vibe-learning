#!/usr/bin/env node
// 装好以后做的事：install.sh 最后运行它。图标坏了、程序挪了地方，也可以单独运行：node setup.mjs
//   1. 确认 Codex 命令行在、登录了
//   2. 在「应用程序」里做「Vibe Learning」图标（mac/make-app.mjs）
//   3. 桌面上放一个指向它的快捷方式
//   4. 打开它：服务在后台开起来，浏览器打开首页
//   5. 打印几句用法
// 测试用的环境变量：VIBE_LEARNING_APP_DIR（图标放哪）、VIBE_LEARNING_DESKTOP（快捷方式放哪）、VIBE_LEARNING_NO_OPEN（不打开）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = 'Vibe Learning';
const DATA = process.env.VIBE_LEARNING_HOME || process.env.VISUAL_LEARNING_HOME || path.join(os.homedir(), '.vibe-learning');
const PORT = Number(process.env.VIBE_LEARNING_PORT || process.env.VISUAL_LEARNING_PORT) || 4178;
const APP_DIR = process.env.VIBE_LEARNING_APP_DIR || (writable('/Applications') ? '/Applications' : path.join(os.homedir(), 'Applications'));
const DESKTOP = process.env.VIBE_LEARNING_DESKTOP || (() => {
  if (process.platform === 'win32') {
    try { return execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Environment]::GetFolderPath(\"DesktopDirectory\")'], { encoding: 'utf8' }).trim() || path.join(os.homedir(), 'Desktop'); } catch { /* 用默认位置 */ }
  }
  return path.join(os.homedir(), 'Desktop');
})();
const APP = path.join(APP_DIR, NAME + '.app');
const notes = [];

if (!['darwin', 'linux', 'win32'].includes(process.platform)) {
  console.error('暂不支持这个操作系统。');
  process.exit(1);
}

// 1. Codex
let codex = '';
try {
  codex = process.env.VIBE_LEARNING_CODEX || (process.platform === 'win32'
    ? execFileSync('where.exe', ['codex'], { encoding: 'utf8' }).split(/\r?\n/).find((p) => /\.(exe|cmd|bat)$/i.test(p))
    : execFileSync('/bin/sh', ['-c', 'command -v codex'], { encoding: 'utf8' }).trim());
} catch { /* 没有 */ }
if (!codex) {
  console.error('找不到 Codex 命令行（codex 命令）。先装好它并登录（npm install -g @openai/codex，然后 codex login），再运行一次。');
  process.exit(1);
}
try {
  // 没登录时它打印 Not logged in、退出码不是 0。用自己配的模型服务（API key 写在环境变量里）的也会这样，所以只提醒，不拦
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(codex)) throw new Error('skip');
  execFileSync(codex, ['login', 'status'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 });
} catch (e) {
  if (/not logged in/i.test(String(e.stdout ?? '') + String(e.stderr ?? ''))) notes.push('Codex 好像还没登录：在终端运行 codex login，照提示登录一次，再回来用。（你用的是自己配的模型服务、不用登录的话，不用管这条。）');
}

// 2. 图标和快捷方式
fs.mkdirSync(DATA, { recursive: true });
if (process.platform === 'darwin') {
  fs.mkdirSync(APP_DIR, { recursive: true });
  execFileSync(process.execPath, [path.join(HERE, 'mac', 'make-app.mjs'), APP_DIR], { stdio: 'inherit' });
  const link = path.join(DESKTOP, NAME);
  try {
    let st = null;
    try { st = fs.lstatSync(link); } catch { /* 没有 */ }
    if (st && st.isSymbolicLink()) fs.unlinkSync(link);
    if (!st || st.isSymbolicLink()) fs.symlinkSync(APP, link);
    else notes.push(`桌面上已经有一个「${NAME}」，没有动它。`);
  } catch { notes.push(`桌面快捷方式没放上，可从应用程序里打开 ${NAME}。`); }
} else {
  // 启动器保存安装时的 PATH 和 Codex 位置，桌面启动时也能找到它们。
  const launcher = path.join(DATA, '_launcher.mjs');
  const marker = '// Vibe Learning launcher';
  if (fs.existsSync(launcher) && !fs.readFileSync(launcher, 'utf8').startsWith(marker)) throw new Error(`${launcher} 已存在，没有覆盖。`);
  const saved = Object.fromEntries(['PATH', 'VIBE_LEARNING_HOME', 'VIBE_LEARNING_PORT', 'CODEX_HOME'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  saved.VIBE_LEARNING_CODEX = codex;
  fs.writeFileSync(launcher, `${marker}\nObject.assign(process.env, ${JSON.stringify(saved)});\nawait import(${JSON.stringify(new URL('./serve.mjs', import.meta.url).href)});\n`);
  try {
    fs.mkdirSync(DESKTOP, { recursive: true });
    if (process.platform === 'win32') {
      const link = path.join(DESKTOP, NAME + '.lnk');
      // 只更新指向本启动器的快捷方式。
      const script = `$w=New-Object -ComObject WScript.Shell; $p=$env:VL_LINK; if (Test-Path -LiteralPath $p) { $old=$w.CreateShortcut($p); if ($old.Arguments -ne ('"' + $env:VL_LAUNCHER + '"')) { exit 2 } }; $s=$w.CreateShortcut($p); $s.TargetPath=$env:VL_NODE; $s.Arguments='"' + $env:VL_LAUNCHER + '"'; $s.WorkingDirectory=$env:VL_DIR; $s.Save()`;
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { env: { ...process.env, VL_LINK: link, VL_LAUNCHER: launcher, VL_NODE: process.execPath, VL_DIR: HERE } });
    } else {
      const quote = (v) => '"' + v.replace(/[\\"`$]/g, '\\$&').replace(/%/g, '%%') + '"';
      const entry = `[Desktop Entry]\nType=Application\nName=Vibe Learning\nX-Vibe-Learning=true\nExec=${quote(process.execPath)} ${quote(launcher)}\nIcon=${path.join(HERE, 'mac', 'icon.svg')}\nTerminal=false\n`;
      const apps = process.env.VIBE_LEARNING_APP_DIR || path.join(os.homedir(), '.local', 'share', 'applications');
      fs.mkdirSync(apps, { recursive: true });
      for (const file of [path.join(apps, 'vibe-learning.desktop'), path.join(DESKTOP, 'Vibe Learning.desktop')]) {
        if (fs.existsSync(file) && !fs.readFileSync(file, 'utf8').includes('X-Vibe-Learning=true\n')) { notes.push(`${file} 已存在，没有覆盖。`); continue; }
        fs.writeFileSync(file, entry, { mode: 0o755 });
      }
    }
  } catch (e) { notes.push(`快捷方式没能创建（${e.message}）；可以运行 node "${path.join(HERE, 'serve.mjs')}" 打开。`); }
}

// 4. 打开：图标会把服务开起来（代码更新过就重启），再打开浏览器
let up = false;
if (!process.env.VIBE_LEARNING_NO_OPEN) {
  try {
    if (process.platform === 'darwin') execFileSync('/usr/bin/open', [APP]);
    else execFileSync(process.execPath, [path.join(HERE, 'serve.mjs')], { stdio: 'inherit' });
    for (let i = 0; i < 60 && !up; i++) {
      await new Promise((r) => setTimeout(r, 250));
      try { up = (await (await fetch(`http://127.0.0.1:${PORT}/__vl`, { signal: AbortSignal.timeout(500) })).json()).app === 'vibe-learning'; } catch { /* 还没起来 */ }
    }
  } catch { /* 下面说 */ }
  if (!up) notes.push(`首页没能自动打开。点一下「${NAME}」图标试试；还不行，看日志 ${path.join(DATA, 'server.log')}。`);
}

// 5. 用法
console.log(`
✓ Vibe Learning 装好了。${up ? '浏览器里已经打开了首页。' : ''}

以后怎么打开
  · 点桌面上的「${NAME}」（Linux 也可从应用菜单打开）
  · 或者在 Codex 里输入 $vibe-learning，或者说「打开 Vibe Learning」

怎么用
  1. 在首页写一句想学的东西，按回车。AI 一边讲一边画图；有先后的事，图会分几页，点「下一步」往下翻。
  2. 哪一段没看懂，用鼠标选中它，点「问 Codex」，问答会挂在旁边。
  3. 想看看自己懂没懂：鼠标移到回答上，点右上角的复述图标，用自己的话讲一遍，AI 会把你讲的画出来，帮你改对。

要知道的
  · 用的是你自己 Codex 的额度和默认模型。每个回答都用高思考力度认真想，比平时聊天花得多。
  · 学习记录只存在这台电脑上（${DATA.replace(os.homedir(), '~')}）。
  · 默认提示词要求 AI 只读当前项目和材料里列出的路径。回答时可写入项目的 files/ 和系统临时目录。想调整读取范围，在 Codex 里说「让 Vibe Learning 能读我电脑上的文件」。
  · 更新：拿到新版的文件夹后，在 Codex 里说「更新 Vibe Learning」。
${notes.length ? '\n还要注意\n' + notes.map((n) => '  · ' + n).join('\n') + '\n' : ''}`);

function writable(dir) {
  try { fs.accessSync(dir, fs.constants.W_OK); return true; } catch { return false; }
}
