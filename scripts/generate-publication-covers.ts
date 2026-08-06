import { execFile } from 'node:child_process';
import { access, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

interface CoverDefinition {
  sourceFile: string;
  outputFile: string;
  pages: [number, number, number];
}

const run = promisify(execFile);
const archiveRoot = path.resolve(import.meta.dirname, '..');
const repositoryRoot = path.resolve(archiveRoot, '..');
const publicationsRoot = path.join(repositoryRoot, 'publications');
const coversRoot = path.join(publicationsRoot, 'covers');
const temporaryRoot = path.join(archiveRoot, 'tmp/publication-covers');

const covers: CoverDefinition[] = [
  {
    sourceFile: 'IVAN_ILIN_magnetic_acceleration.pdf',
    outputFile: 'magnetic-acceleration.jpg',
    pages: [2, 15, 16],
  },
  {
    sourceFile: 'IVAN_ILIN_Budker_Institute_of_Nuclear_Physics.pdf',
    outputFile: 'belle-ii-electronics-testing.jpg',
    pages: [1, 8, 9],
  },
  {
    sourceFile: 'IVAN_ILIN_WaveGlow_acceleration.pdf',
    outputFile: 'waveglow-acceleration.jpg',
    pages: [1, 37, 38],
  },
];

const compositeFilter = [
  '[0:v]scale=-2:800:flags=lanczos,pad=iw+8:ih+8:4:4:color=white,drawbox=x=0:y=0:w=iw:h=ih:color=0x444444:t=4[left]',
  '[1:v]scale=-2:800:flags=lanczos,pad=iw+8:ih+8:4:4:color=white[one]',
  '[2:v]scale=-2:800:flags=lanczos,pad=iw+8:ih+8:4:4:color=white[two]',
  '[left][one][two]hstack=inputs=3,format=yuvj420p[out]',
].join(';');

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

async function main(): Promise<void> {
  await assertCommand('pdftoppm');
  await assertCommand('ffmpeg');
  await rm(temporaryRoot, { recursive: true, force: true });
  await Promise.all([
    mkdir(temporaryRoot, { recursive: true }),
    mkdir(coversRoot, { recursive: true }),
  ]);

  try {
    for (const cover of covers) await generateCover(cover);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }

  console.log(`Generated ${covers.length} publication covers in ${path.relative(repositoryRoot, coversRoot)}/.`);
}

async function generateCover(cover: CoverDefinition): Promise<void> {
  const pdfPath = path.join(publicationsRoot, cover.sourceFile);
  await access(pdfPath);

  const renderedPages: string[] = [];
  for (const [index, page] of cover.pages.entries()) {
    const prefix = path.join(temporaryRoot, `${path.parse(cover.outputFile).name}-${index + 1}`);
    await run('pdftoppm', [
      '-f', String(page),
      '-l', String(page),
      '-scale-to', '1400',
      '-png',
      '-singlefile',
      pdfPath,
      prefix,
    ]);
    renderedPages.push(`${prefix}.png`);
  }

  await run('ffmpeg', [
    '-y',
    '-loglevel', 'error',
    ...renderedPages.flatMap((page) => ['-i', page]),
    '-filter_complex', compositeFilter,
    '-map', '[out]',
    '-q:v', '2',
    path.join(coversRoot, cover.outputFile),
  ]);
}

async function assertCommand(command: string): Promise<void> {
  try {
    await run(command, [command === 'pdftoppm' ? '-v' : '-version']);
  } catch {
    throw new Error(
      `Required command «${command}» is unavailable. Install Poppler and FFmpeg before regenerating publication covers.`,
    );
  }
}
