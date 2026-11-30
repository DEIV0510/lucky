// Recorrido de la tienda física (video original del cliente) para la sección «La tienda».
// - Sin audio, 480×854, 24 fps, H.264 con faststart (empieza a reproducir antes de bajar entero).
// - Póster AVIF/WebP de un cuadro real del video.
// Requiere ffmpeg: variable FFMPEG o el ejecutable de winget (Gyan.FFmpeg).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { MATERIAL, VIDEO } from './imagenes.config.mjs';

const ffmpeg =
  process.env.FFMPEG ||
  path.join(os.homedir(), 'AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0-full_build/bin/ffmpeg.exe');
const src = path.join(MATERIAL, VIDEO);
const OUT = 'public/video';
const POSTER_SEG = process.env.POSTER_SEG || '17';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

execFileSync(ffmpeg, [
  '-v', 'error', '-y', '-i', src,
  '-an', '-vf', 'scale=480:-2:flags=lanczos,fps=24',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '31', '-tune', 'film', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', `${OUT}/tienda-lucky.mp4`,
]);

const frame = path.join('.cache', 'poster.png');
fs.mkdirSync('.cache', { recursive: true });
execFileSync(ffmpeg, ['-v', 'error', '-y', '-ss', POSTER_SEG, '-i', src, '-frames:v', '1', '-vf', 'scale=480:-2:flags=lanczos', frame]);
await sharp(frame).avif({ quality: 55, effort: 6 }).toFile(`${OUT}/tienda-poster.avif`);
await sharp(frame).webp({ quality: 78, effort: 6 }).toFile(`${OUT}/tienda-poster.webp`);

for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0), 'KB');
