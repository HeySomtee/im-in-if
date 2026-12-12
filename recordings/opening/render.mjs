import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const ffmpeg = process.env.OPENING_FFMPEG || 'ffmpeg';
const fps = 30, frameCount = 660;
const previewTimes = [0.35, 2.85, 4.80, 5.75, 7.75, 10.55, 12.30, 13.02, 14.10, 15.95, 16.55, 17.45, 18.50, 19.60, 20.75, 21.90];
const args = process.argv.slice(2);
const previewOnly = args.length === 1 && args[0] === '--preview';
if (args.length && !previewOnly && !(args.length === 2 && args[0] === '--stills')) {
  throw Error('Use node render.mjs [--preview | --stills <directory>].');
}
const stillDirectory = args[0] === '--stills' && resolve(args[1]);

const files = new Map();
for (const [name, type] of [['animation.html', 'text/html; charset=utf-8'], ['animation.js', 'text/javascript; charset=utf-8'], ['narration.wav', 'audio/wav']]) {
  files.set('/recordings/opening/' + name, [join(here, name), type]);
}
for (const name of ['dm-sans-latin-400-normal', 'dm-sans-latin-500-normal', 'dm-sans-latin-600-normal', 'dm-sans-latin-700-normal', 'spectral-latin-400-italic']) {
  const family = name.startsWith('spectral') ? 'spectral' : 'dm-sans';
  const asset = '/node_modules/@fontsource/' + family + '/files/' + name + '.woff2';
  files.set(asset, [join(repo, asset.slice(1)), 'font/woff2']);
}
for (const [path] of files.values()) if (!existsSync(path)) throw Error('Missing film source: '+path);
const server = createServer((req, res) => {
  const entry = files.get(req.url);
  if (!entry) { res.writeHead(404); res.end(); return; }
  const size = statSync(entry[0]).size;
  const headers = { 'Content-Type': entry[1], 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]),size-1) : size-1;
  if ((req.headers.range && !range) || start>end) {
    res.writeHead(416,{...headers,'Content-Range':'bytes */'+size});res.end();return;
  }
  if (range) headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  res.writeHead(range?206:200,{...headers,'Content-Length':end-start+1});
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(entry[0],{start,end}).pipe(res);
});
let browser, encoderProcess;
const output = join(here, 'opening.mp4');
const pending = join(here, 'opening.pending-' + process.pid + '.mp4');
async function main() {
  try {
    server.listen(0, '127.0.0.1');
    await once(server,'listening');
    const url = 'http://127.0.0.1:'+server.address().port+'/recordings/opening/animation.html';
    if (previewOnly) {
      console.log('Open '+url+' and use the audio controls to play or scrub. Press Ctrl+C to close.');
      await Promise.race([once(process,'SIGINT'),once(process,'SIGTERM')]);
      return;
    }
    const { chromium } = require(process.env.OPENING_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch({
      headless: true,
      ...(process.env.OPENING_CHROME ? { executablePath: process.env.OPENING_CHROME } : {})
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    let pageError;
    page.on('pageerror', error => { pageError=error; });
    await page.goto(url);
    await page.evaluate(() => window.movieReady);
    const fontsLoaded = await page.evaluate(() => [...document.fonts].every(font => font.status === 'loaded'));
    if (!fontsLoaded) throw Error('The editable master could not load all local brand fonts.');
    const frame = async (time, format) => {
      const bytes = await page.evaluate(({time,format}) => {
        window.drawOpening(time);
        return document.querySelector('canvas').toDataURL(format, .975).split(',')[1];
      }, {time,format});
      if (pageError) throw pageError;
      return Buffer.from(bytes, 'base64');
    };
    if (stillDirectory) {
      await mkdir(stillDirectory,{recursive:true});
      for (const time of previewTimes) {
        await writeFile(join(stillDirectory, 'frame-'+time.toFixed(2)+'.png'), await frame(time,'image/png'));
      }
    } else {
      encoderProcess = spawn(ffmpeg, [
        '-hide_banner','-loglevel','error','-y',
        '-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
        '-i',join(here,'narration.wav'),'-f','webvtt','-i',join(here,'voiceover.vtt'),
        '-map','0:v:0','-map','1:a:0','-map','2:s:0',
        '-vf','scale=out_color_matrix=bt709:out_range=tv,setsar=1',
        '-c:v','libx264','-threads','4','-preset','medium','-crf','17','-pix_fmt','yuv420p',
        '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
        '-c:a','aac','-b:a','160k','-ar','48000','-c:s','mov_text','-disposition:s:0','0',
        '-metadata:s:a:0','language=eng','-metadata:s:s:0','language=eng','-metadata:s:s:0','handler_name=English captions',
        '-map_metadata','-1','-metadata','title=I’m In If | Opening concept illustration',
        '-movflags','+faststart',pending
      ], {stdio:['pipe','inherit','inherit'],windowsHide:true});
      const result = new Promise((resolve,reject)=>{
        encoderProcess.once('error',reject);
        encoderProcess.once('close',code=>code===0?resolve():reject(Error('FFmpeg exited with '+code)));
      });
      // Capture early encoder failures while frames are still being drawn.
      let failed;
      result.catch(error=>{failed=error;});
      encoderProcess.stdin.on('error',error=>{failed=error;});
      for (let i=0;i<frameCount;i++) {
        const bytes = await frame(i/fps,'image/jpeg');
        if(failed)throw failed;
        if(!encoderProcess.stdin.write(bytes))await Promise.race([once(encoderProcess.stdin,'drain'),result]);
        if(i%150===0)console.log('Rendered frame '+i+' / '+frameCount);
      }
      encoderProcess.stdin.end();
      await result;
      await rename(pending,output);
      console.log('Exported 1920 × 1080, 30 fps, 22.00 s to '+output);
    }
  } finally {
    if(encoderProcess && encoderProcess.exitCode===null)encoderProcess.kill();
    if(browser)await browser.close();
    server.close();
    await rm(pending,{force:true});
  }
}
await main();
