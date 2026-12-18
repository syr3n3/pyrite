// Records the app while a script drives it: a visible pointer, captions, and a spoken line for
// each step. The voice is Kokoro's Heart when kokoro-js is installed (npm install --no-save
// kokoro-js@1, which downloads the voice model the first time), and the Windows voice otherwise.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const WIDTH = 1920;
const HEIGHT = 1080;
const RATE = 24000;
const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const KOKORO_VOICE = 'af_heart';
// Spellings that make Kokoro say a word right. The captions keep the real words. Its phonemizer
// says "Python" with a weak second vowel, like "pie-thn".
const SAY = [[/\bPython\b/g, 'Pythonn']];
const PAUSE_MS = 350;

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Speaks every line and returns its 16-bit samples and how long it takes.
async function speak(lines, folder) {
  const kokoro = await import('kokoro-js').catch(() => null);
  const voices = kokoro ? await speakKokoro(kokoro.KokoroTTS, lines) : speakWindows(lines, folder);
  return voices.map((samples) => ({ samples, ms: (samples.length / 2 / RATE) * 1000 }));
}

async function speakKokoro(KokoroTTS, lines) {
  const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: 'fp32', device: 'cpu' });
  const voices = [];
  for (const line of lines) {
    const said = SAY.reduce((text, [word, spelling]) => text.replace(word, spelling), line);
    const { audio, sampling_rate: rate } = await tts.generate(said, { voice: KOKORO_VOICE });
    if (rate !== RATE) throw new Error(`Kokoro spoke at ${rate} Hz, not ${RATE}.`);
    const samples = Buffer.alloc(audio.length * 2);
    audio.forEach((v, i) => samples.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
    voices.push(samples);
  }
  return voices;
}

function speakWindows(lines, folder) {
  console.warn('kokoro-js is not installed, so the video uses the Windows voice.');
  const list = join(folder, 'lines.json');
  writeFileSync(list, JSON.stringify(lines));
  const script = `
    Add-Type -AssemblyName System.Speech
    $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $voice.SelectVoice('Microsoft Zira Desktop')
    $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(${RATE}, 'Sixteen', 'Mono')
    $i = 0
    foreach ($line in (Get-Content -Raw -Encoding UTF8 $env:LINES | ConvertFrom-Json)) {
      $voice.SetOutputToWaveFile((Join-Path $env:FOLDER "$i.wav"), $format)
      $voice.Speak($line)
      $i++
    }
    $voice.Dispose()`;
  const env = { ...process.env, LINES: list, FOLDER: folder };
  execFileSync('powershell', ['-NoProfile', '-Command', script], { env, stdio: 'inherit' });
  return lines.map((_, i) => {
    const file = readFileSync(join(folder, `${i}.wav`));
    return file.subarray(file.indexOf('data') + 8);
  });
}

function wav(samples) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

// Runs in the page. The overlay is a popover so it stays above dialogs, and takes no clicks.
function addOverlay() {
  const el = document.createElement('div');
  el.id = 'tour';
  el.popover = 'manual';
  el.innerHTML = `
    <style>
      #tour { position: fixed; inset: 0; width: 100vw; height: 100vh; margin: 0; padding: 0; border: 0;
        background: none; pointer-events: none; overflow: hidden; font-family: Inter, sans-serif; }
      #tour .pointer { position: absolute; left: 0; top: 0; width: 26px; z-index: 2; filter: drop-shadow(0 1px 2px #0008); }
      #tour .click { position: absolute; width: 36px; height: 36px; margin: -18px; border-radius: 50%;
        background: #e0b13c88; opacity: 0; }
      #tour .caption { position: absolute; left: 50%; transform: translateX(-50%); max-width: 900px; width: max-content;
        padding: 9px 18px; border-radius: 10px; background: #2b2410; color: #fff6dc; border: 1px solid #e0b13c; z-index: 2; font-size: 17px;
        line-height: 1.4; text-align: center; }
      #tour .card { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 14px;
        background: #17161a; color: #f7f3e8; opacity: 0; transition: opacity .5s; z-index: 1; }
      #tour .card b { font-size: 46px; } #tour .card span { font-size: 20px; color: #e0b13c; }
    </style>
    <div class="card"><img width="96" alt=""><b></b><span></span></div>
    <div class="caption" hidden></div><div class="click"></div>
    <svg class="pointer" viewBox="0 0 24 24"><path d="M5 2v17l4.600-4.300 3 6.900 3-1.300-3-6.800 6.400-.3z" fill="#fff" stroke="#17161a" stroke-width="1.400"/></svg>`;
  document.body.append(el);
  el.showPopover();
  // Back above each dialog that opens.
  const raise = () => {
    el.hidePopover();
    el.showPopover();
  };
  new MutationObserver(raise).observe(document.body, { subtree: true, attributeFilter: ['open'] });
}

export class Recorder {
  frames = [];
  spoken = [];
  #cut = 0;
  #cutting = false;
  #at = { x: 640, y: 360 };

  constructor(app, page, folder) {
    Object.assign(this, { app, page, folder });
  }

  async start(icon) {
    mkdirSync(join(this.folder, 'frames'), { recursive: true });
    await this.app.evaluate(
      ({ BrowserWindow, screen }, size) => {
        const win = BrowserWindow.getAllWindows()[0];
        const scale = screen.getPrimaryDisplay().scaleFactor;
        win.setContentSize(Math.round(size[0] / scale), Math.round(size[1] / scale));
        win.center();
      },
      [WIDTH, HEIGHT],
    );
    await wait(800);
    await this.page.evaluate(addOverlay);
    await this.page.evaluate((src) => (document.querySelector('#tour img').src = src), icon);
    this.client = await this.page.context().newCDPSession(this.page);
    this.client.on('Page.screencastFrame', ({ data, sessionId }) => {
      this.client.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
      if (this.#cutting) return;
      const file = join(this.folder, 'frames', `${this.frames.length}.jpg`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      this.frames.push({ file, at: this.#now() });
    });
    this.started = Date.now();
    await this.client.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: WIDTH, maxHeight: HEIGHT });
  }

  #now() {
    return Date.now() - this.started - this.#cut;
  }

  // Does something that shouldn't be seen in the video.
  async cut(action) {
    const from = Date.now();
    this.#cutting = true;
    await action();
    this.#cut += Date.now() - from;
    this.#cutting = false;
  }

  async picture(path) {
    await this.cut(async () => {
      const show = (on) =>
        this.page.evaluate((v) => (document.querySelector('#tour').style.opacity = v), on ? '1' : '0');
      await show(false);
      await wait(150);
      await this.page.screenshot({ path });
      await show(true);
      await wait(100);
    });
  }

  async card(title, text) {
    await this.page.evaluate(
      ([title, text]) => {
        const card = document.querySelector('#tour .card');
        if (title) {
          card.querySelector('b').textContent = title;
          card.querySelector('span').textContent = text;
        }
        card.style.opacity = title ? '1' : '0';
        document.querySelector('#tour .pointer').style.visibility = title ? 'hidden' : 'visible';
      },
      [title, text],
    );
  }

  // Plays the steps: [words, action, options]. Each lasts as long as its words or its action,
  // whichever is longer.
  async play(steps) {
    const voices = await speak(
      steps.map((s) => s[0]),
      this.folder,
    );
    await this.start(this.icon);
    for (const [i, [words, action, { captionOnTop = false } = {}]] of steps.entries()) {
      await this.page.evaluate(
        ([words, top]) => {
          const caption = document.querySelector('#tour .caption');
          caption.hidden = false;
          caption.textContent = words;
          caption.style.top = top ? '48px' : '';
          caption.style.bottom = top ? '' : '34px';
        },
        [words, captionOnTop],
      );
      this.spoken.push({ at: this.#now(), samples: voices[i].samples });
      console.warn(`${(this.#now() / 1000).toFixed(1)}s  ${words}`);
      await Promise.all([action?.(), this.#spend(voices[i].ms + PAUSE_MS)]);
    }
  }

  // Waits in video time, which stands still during a cut.
  async #spend(ms) {
    const until = this.#now() + (process.env.DRY ? 0 : ms);
    while (this.#cutting || this.#now() < until) await wait(20);
  }

  async glide(x, y, ms = 600) {
    const from = this.#at;
    this.#at = { x, y };
    await this.page.evaluate(
      ([x, y, ms]) => {
        const tour = document.querySelector('#tour');
        const pointer = tour.querySelector('.pointer');
        pointer.style.transition = `transform ${ms}ms ease-in-out`;
        pointer.style.transform = `translate(${x - 5}px, ${y - 2}px)`;
      },
      [x, y, ms],
    );
    const steps = Math.max(1, Math.round(ms / 40));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const eased = t * t * (3 - 2 * t);
      await this.page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
      await wait(ms / steps - 4);
    }
    await wait(80);
  }

  async over(target, ms, { x = 0.5, y = 0.5 } = {}) {
    const box = await target.boundingBox();
    if (!box) throw new Error(`Not on the screen: ${target}`);
    await this.glide(box.x + box.width * x, box.y + box.height * y, ms);
  }

  async click(target, { twice = false, ...where } = {}) {
    if (target) await this.over(target, 600, where);
    const { x, y } = this.#at;
    await this.page.evaluate(
      ([x, y]) => {
        const ring = document.querySelector('#tour .click');
        Object.assign(ring.style, { left: `${x}px`, top: `${y}px` });
        ring.animate(
          [
            { opacity: 1, scale: 0.3 },
            { opacity: 0, scale: 1.4 },
          ],
          450,
        );
      },
      [x, y],
    );
    await this.page.mouse.click(x, y, { clickCount: twice ? 2 : 1 });
    await wait(250);
  }

  async drag(to, ms = 700) {
    await this.page.mouse.down();
    await this.glide(to.x, to.y, ms);
    await this.page.mouse.up();
    await wait(150);
  }

  async type(text, ms = 55) {
    for (const letter of text) {
      await this.page.keyboard.insertText(letter);
      await wait(ms);
    }
  }

  async finish(ffmpeg, target) {
    const end = this.#now();
    await this.client.send('Page.stopScreencast');
    const audio = Buffer.alloc(Math.ceil((end / 1000) * RATE) * 2);
    for (const { at, samples } of this.spoken) samples.copy(audio, Math.round((at / 1000) * RATE) * 2);
    writeFileSync(join(this.folder, 'voice.wav'), wav(audio));
    const list = this.frames.map((f, i) => {
      const next = this.frames[i + 1]?.at ?? end;
      return `file '${f.file.replace(/\\/g, '/')}'\nduration ${(Math.max(next - f.at, 1) / 1000).toFixed(3)}`;
    });
    writeFileSync(join(this.folder, 'frames.txt'), list.join('\n'));
    const input = [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      join(this.folder, 'frames.txt'),
      '-i',
      join(this.folder, 'voice.wav'),
    ];
    const video = [
      '-vf',
      `fps=30,scale=${WIDTH}:${HEIGHT}:flags=lanczos,setsar=1,format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '27',
      '-tune',
      'animation',
    ];
    execFileSync(
      ffmpeg,
      [
        '-y',
        '-loglevel',
        'error',
        ...input,
        ...video,
        '-c:a',
        'aac',
        '-b:a',
        '80k',
        '-movflags',
        '+faststart',
        '-shortest',
        target,
      ],
      { stdio: 'inherit' },
    );
  }
}
