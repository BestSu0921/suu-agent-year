import { readFile, writeFile, rename, mkdir, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { collect } from './sources.mjs';
import { aggregate } from './report.mjs';
import { localPath } from './readonly.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export async function render(data) {
  const [html,css,metrics,art,ui] = await Promise.all(['index.html','year.css','stats.js','art.js','year.js'].map(n=>readFile(join(here,'view',n),'utf8')));
  const json = JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  return html.replace('/*INLINE_CSS*/',()=>css)
    .replace('<!--DATA-->',()=>json).replace('/*INLINE_JS*/',()=>[metrics,art,ui].join('\n'));
}

export async function save(data, folder = join(here, 'output')) {
  const content = await render(data);
  await mkdir(folder, {recursive:true});
  if ((await lstat(folder)).isSymbolicLink()) throw Error('Output directory is a link');
  const tmp = join(folder, '.yearbook-'+process.pid+'.tmp');
  await writeFile(tmp,content,{encoding:'utf8',flag:'wx',mode:0o600});
  await rename(tmp,join(folder,'2026.html'));
}

async function readEstimate() {
  const path=join(here,'trae.local.json');
  if (!localPath(path)) throw Error('Invalid local file');
  try { return JSON.parse(await readFile(path,'utf8')); }
  catch (error) { if (error.code==='ENOENT') return null; throw error; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < 22 || (major === 22 && minor < 5)) {
      console.warn(`当前 Node.js 为 ${process.version}，建议升级到 Node.js 24+（低版本将跳过依赖 SQLite 的记录）。`);
    }
    const hideTokens = process.argv.includes('--hide-tokens');
    console.log('正在本机读取 2026 用量…');
    const estimate=await readEstimate();
    const report=aggregate(await collect(undefined,undefined,name=>console.log('已检查 '+name)),new Date(),estimate);
    await save(report);
    for (const {id,status} of report.sources) console.log(id + '  ' + ({ok:'已计入',partial:'部分计入',missing:'未采集',manual:'手动估算'})[status]);
    console.log('离线年报已生成：output/2026.html');
    if (process.argv.includes('--all')) {
      try {
        const {exportMedia}=await import('./media.mjs');
        await exportMedia(report,join(here,'output'),{conceal:hideTokens});
      } catch (error) {
        console.error('本次媒体未全部生成。',error?.message || '请检查本机浏览器、FFmpeg 和可写空间。');
        process.exitCode=2;
      }
    }
  } catch (error) {
    console.error('未能生成年报：', error?.message || String(error));
    console.error('请检查 Node.js 版本（推荐 24+）、trae.local.json 格式和输出目录写入权限。');
    process.exitCode=1;
  }
}
