/**
 * Downloads a binary artifact via same-origin fetch() instead of raw <a href>,
 * preventing sandboxed iframe navigations from hitting cookie-check HTML interstitials.
 */
function assertNotCookieInterstitial(res: Response): void {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
    throw new Error(
      'Прокси предпросмотра перехватил загрузку страницей проверки cookies. Откройте приложение в отдельной вкладке браузера и повторите скачивание.',
    );
  }
}

async function assertBlobNotHtml(blob: Blob): Promise<void> {
  if (blob.size > 0 && blob.size < 32_768) {
    const head = (await blob.slice(0, 64).text()).trimStart().toLowerCase();
    if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
      throw new Error(
        'Вместо архива пришла HTML-страница проверки cookies. Откройте приложение в новой вкладке и скачайте файл оттуда.',
      );
    }
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export async function downloadBinaryFile(
  url: string,
  fallbackName: string,
  init?: RequestInit,
): Promise<void> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...init,
  });

  if (!res.ok) {
    throw new Error(`Ошибка загрузки (${res.status}): ${res.statusText || 'сервер не вернул файл'}`);
  }

  assertNotCookieInterstitial(res);
  const blob = await res.blob();
  await assertBlobNotHtml(blob);

  let filename = fallbackName;
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)"?/i);
  if (match?.[1]) {
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      filename = match[1];
    }
  }

  triggerBlobDownload(blob, filename);
}

/**
 * Downloads a large (~50 MB+) artifact in safe HTTP Range chunks (default 8 MB)
 * so responses stay well below hosting proxy limits while showing live progress.
 */
export async function downloadChunkedFile(
  url: string,
  filename: string,
  totalSize: number,
  chunkSize = 8 * 1024 * 1024,
  mimeType = 'application/zip',
  onProgress?: (loaded: number, total: number) => void,
): Promise<void> {
  const parts: BlobPart[] = [];
  let loaded = 0;

  while (loaded < totalSize) {
    const end = Math.min(totalSize - 1, loaded + chunkSize - 1);
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        Range: `bytes=${loaded}-${end}`,
      },
    });

    if (res.status !== 206 && res.status !== 200) {
      throw new Error(`Ошибка загрузки части архива (${res.status}).`);
    }

    assertNotCookieInterstitial(res);
    const chunk = await res.blob();
    await assertBlobNotHtml(chunk);
    if (chunk.size === 0) {
      throw new Error('Сервер вернул пустой фрагмент архива.');
    }

    parts.push(chunk);
    loaded += chunk.size;
    onProgress?.(Math.min(loaded, totalSize), totalSize);

    // If server ignored Range and sent full response in one shot
    if (res.status === 200) {
      break;
    }
  }

  triggerBlobDownload(new Blob(parts, { type: mimeType }), filename);
}
