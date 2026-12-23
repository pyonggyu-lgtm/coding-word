// 설치된 크롬을 화면 없이 띄워 실제 index.html과 app.js를 시험한다. 저장만 fake-store.js가 대신한다.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';

const ROOT = path.join(import.meta.dirname, '..');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(existsSync);
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const HELPERS = `
  window.$ = (id) => document.getElementById(id);
  window.wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));
  window.names = () => [...document.querySelectorAll('#list strong')].map((e) => e.textContent);
  window.row = (n) => [...document.querySelectorAll('#list li')].find((r) => r.querySelector('strong').textContent.startsWith(n));
  window.find = async (q) => { $('search').value = q; $('search').dispatchEvent(new Event('input')); await wait(); return names(); };
  window.fill = (term, reading, meaning) => { $('term').value = term; $('reading').value = reading; $('meaning').value = meaning; };
  window.save = async () => { $('form').requestSubmit(); await wait(); };
  window.__asked = [];
  window.__answer = true;
  window.confirm = (text) => { window.__asked.push(text); return window.__answer; };
  window.SpeechRecognition = class { start() { window.__voice = this; } stop() { this.onend(); } abort() { this.onend(); } };
`;

export const hasChrome = !!CHROME;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startBrowser() {
  let mode = 'ok';
  const sockets = [];
  const server = http.createServer((req, res) => {
    if (mode === 'hang') return;
    if (mode === 'error') { res.writeHead(503); res.end('Service Unavailable'); return; }
    let name = new URL(req.url, 'http://x').pathname;
    if (name === '/') name = '/index.html';
    if (name === '/store.js') name = '/tests/fake-store.js';
    try {
      const body = readFileSync(path.join(ROOT, name));
      res.writeHead(200, { 'content-type': TYPES[path.extname(name)] ?? 'text/plain', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const profile = mkdtempSync(path.join(os.tmpdir(), 'coding-word-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--no-first-run',
    `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  await sleep(100);
  const debug = `http://127.0.0.1:${readFileSync(portFile, 'utf8').split('\n')[0]}`;

  // localhost에서는 서비스 워커를 쓰지 않으므로, 그 시험만 host를 127.0.0.1로 연다.
  async function open(opt = {}, { host = 'localhost', width = 375 } = {}) {
    const target = await (await fetch(`${debug}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    sockets.push(socket);
    await new Promise((r) => { socket.onopen = r; });
    let last = 0;
    const waiting = new Map();
    const errors = [];
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) waiting.get(message.id)(message.result ?? message);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description);
    };
    // 멈춘 페이지는 응답하지 않으므로 5초 뒤 실패로 처리한다.
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} 응답 없음`)), 5000);
      waiting.set(++last, (result) => { clearTimeout(timer); resolve(result); });
      socket.send(JSON.stringify({ id: last, method, params }));
    });
    const run = async (code) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
      return result.value;
    };
    const goto = async (ms = 500) => {
      send('Page.navigate', { url: `http://${host}:${server.address().port}/` }).catch(() => {});
      await sleep(ms);
    };
    const press = async (key) => {
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: { Escape: 27 }[key] });
      }
      await sleep(100);
    };
    // 실제 사용자처럼 누르고 입력한다.
    const type = async (id, text) => {
      const [x, y] = await run(`const b = $('${id}').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]`);
      for (const kind of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type: kind, x, y, button: 'left', clickCount: 1 });
      }
      await send('Input.insertText', { text });
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.bringToFront');
    await send('Emulation.setDeviceMetricsOverride', { width, height: 700, deviceScaleFactor: 1, mobile: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__opt = ${JSON.stringify(opt)};${HELPERS}` });
    await goto();
    return { run, goto, press, type, send, errors };
  }

  async function close() {
    sockets.forEach((s) => s.close());
    server.closeAllConnections();
    server.close();
    const exited = new Promise((r) => { chrome.once('exit', r); });
    chrome.kill();
    await exited;
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch { /* 크롬이 아직 쓰는 파일은 운영체제의 임시 폴더 정리에 맡긴다. */ }
  }
  return { open, close, setMode: (next) => { mode = next; } };
}
