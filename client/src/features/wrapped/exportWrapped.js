import { toPng } from 'html-to-image';
import JSZip from 'jszip';

export const EXPORT_FORMATS = {
  story: {
    label: 'Story 9:16 (1080x1920)',
    shortLabel: '9:16',
    canvasWidth: 540,
    canvasHeight: 960,
    width: 1080,
    height: 1920,
  },
  feed: {
    label: 'Feed 4:5 (1080x1350)',
    shortLabel: '4:5',
    canvasWidth: 540,
    canvasHeight: 675,
    width: 1080,
    height: 1350,
  },
  square: {
    label: 'Square 1:1 (1080x1080)',
    shortLabel: '1:1',
    canvasWidth: 540,
    canvasHeight: 540,
    width: 1080,
    height: 1080,
  },
};

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    }),
  ]);
}

async function waitForAssets(node) {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await withTimeout(
        Promise.allSettled([
          document.fonts.ready,
          document.fonts.load('700 24px "Plus Jakarta Sans"'),
          document.fonts.load('800 32px "Plus Jakarta Sans"'),
          document.fonts.load('700 24px "IBM Plex Mono"'),
        ]),
        2500
      );
    } catch {
      // Proceed even if browser font promise rejects
    }
  }

  const images = Array.from(node?.querySelectorAll?.('img') || []);
  await Promise.all(
    images.map((img) => {
      if (img.complete) return Promise.resolve();
      return withTimeout(
        new Promise((resolve) => {
          const done = () => {
            img.removeEventListener('load', done);
            img.removeEventListener('error', done);
            resolve();
          };
          img.addEventListener('load', done);
          img.addEventListener('error', done);
        }),
        2500
      );
    })
  );
}

export async function renderNodeToPngBlob(node, formatKey = 'story', backgroundColor = '#07131A') {
  const format = EXPORT_FORMATS[formatKey] || EXPORT_FORMATS.story;
  await waitForAssets(node);

  const dataUrl = await toPng(node, {
    width: format.canvasWidth,
    height: format.canvasHeight,
    pixelRatio: 2,
    backgroundColor,
    cacheBust: false,
    skipAutoScale: true,
    style: {
      width: `${format.canvasWidth}px`,
      height: `${format.canvasHeight}px`,
      transform: 'none',
      borderRadius: '0px',
    },
  });

  const resp = await fetch(dataUrl);
  if (!resp.ok) {
    throw new Error('Failed to encode PNG blob');
  }
  return resp.blob();
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportSlidesAsZip({
  nodesBySlideId,
  slides,
  username,
  year,
  formatKey,
  bg,
  onProgress,
}) {
  const zip = new JSZip();
  const safeUser = String(username || 'github').replace(/[^a-zA-Z0-9_-]/g, '');
  for (let i = 0; i < slides.length; i += 1) {
    const slide = slides[i];
    const node = nodesBySlideId[slide.id];
    if (!node) continue;
    if (typeof onProgress === 'function') {
      onProgress(i + 1, slides.length);
    }
    const blob = await renderNodeToPngBlob(node, formatKey, bg);
    const num = String(i + 1).padStart(2, '0');
    zip.file(`gitwrap-${safeUser}-${year}-${num}-${slide.id}.png`, blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `gitwrap-${safeUser}-${year}-${formatKey}.zip`);
}
