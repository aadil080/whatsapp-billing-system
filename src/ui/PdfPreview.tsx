import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// The worker is bundled with the extension; nothing is loaded from a remote origin.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PreviewStatus {
  ok: boolean;
  pageCount?: number;
}

interface Props {
  pdf: Blob;
  onStatus: (status: PreviewStatus) => void;
}

/** Renders one page at a time from a copy of the bytes; the stored PDF is never rewritten. */
export function PdfPreview({ pdf, onStatus }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  useEffect(() => {
    let cancelled = false;
    let task: pdfjs.PDFDocumentLoadingTask | null = null;
    setDoc(null);
    setPage(1);
    setError(null);

    void (async () => {
      try {
        const data = new Uint8Array(await pdf.arrayBuffer());
        task = pdfjs.getDocument({ data });
        const loaded = await task.promise;
        if (cancelled) return;
        setDoc(loaded);
        onStatusRef.current({ ok: true, pageCount: loaded.numPages });
      } catch (e) {
        if (cancelled) return;
        const locked = e instanceof Error && e.name === 'PasswordException';
        setError(locked ? 'The receipt PDF is password-protected.' : 'The receipt PDF could not be previewed.');
        onStatusRef.current({ ok: false });
      }
    })();

    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [pdf]);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;

    void (async () => {
      try {
        const pdfPage = await doc.getPage(page);
        const base = pdfPage.getViewport({ scale: 1 });
        const width = containerRef.current?.clientWidth || base.width;
        const scale = Math.min(width / base.width, 2) * (window.devicePixelRatio || 1);
        const viewport = pdfPage.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await pdfPage.render({ canvas, viewport }).promise;
      } catch {
        if (!cancelled) setError('The receipt PDF could not be previewed.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  if (error) {
    return (
      <div className="error" role="alert">
        {error}
      </div>
    );
  }

  return (
    <div className="preview" ref={containerRef}>
      <canvas ref={canvasRef} aria-label={`Receipt preview, page ${page}`} />
      {doc && (
        <div className="preview-controls">
          <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
            Previous page
          </button>
          <span aria-live="polite">
            Page {page} of {doc.numPages}
          </span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= doc.numPages}>
            Next page
          </button>
        </div>
      )}
      {!doc && <p className="muted">Loading preview…</p>}
    </div>
  );
}
