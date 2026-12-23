import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Images, PencilLine, X } from 'lucide-react';

/**
 * Langkah 1 Catat: layar kamera penuh kayak desain (board H-Kamera). Kotak bidik di tengah,
 * Galeri / jepret / Manual di bawah.
 *
 * Kamera live (`getUserMedia`, kamera belakang) cuma jalan di HTTPS atau localhost. Kalau
 * ga dapet (dibuka lewat http LAN, izin ditolak, ga ada kamera), tampilannya sama dan tombol
 * jepret buka kamera bawaan HP lewat `onNativeCamera`.
 */
export default function ReceiptCamera({
  progress,
  onFile,
  onNativeCamera,
  onGallery,
  onManual,
  onClose,
}: {
  progress: ReactNode;
  onFile: (file: File) => void;
  onNativeCamera: () => void;
  onGallery: () => void;
  onManual: () => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return;
    let stream: MediaStream | null = null;
    let gone = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((got) => {
        if (gone) return got.getTracks().forEach((track) => track.stop());
        stream = got;
        if (video.current) video.current.srcObject = got;
        setLive(true);
      })
      .catch(() => setLive(false));
    return () => {
      gone = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function shoot() {
    const v = video.current;
    if (!live || !v || !v.videoWidth) return onNativeCamera();
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 180);
    canvas.toBlob((blob) => blob && onFile(new File([blob], 'struk.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.92);
  }

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0b0b0b] text-[#f5f5f5]">
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        aria-hidden
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${live ? 'opacity-100' : 'opacity-0'}`}
      />

      {/* Kotak bidik: luarnya digelapin, dalemnya bening. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-10 bottom-[230px] top-[130px] rounded-[20px] border-2 border-[rgb(255_252_244/0.85)] shadow-[0_0_0_2000px_rgb(0_0_0/0.35)]"
      />

      <div className="safe-top relative">
        <div className="mt-3 flex h-11 items-center px-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="press mx-1.5 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[rgb(28_28_28/0.82)]"
          >
            <X size={22} strokeWidth={1.8} aria-hidden />
          </button>
          <h1 className="flex-1 text-center font-display text-[17px] font-semibold leading-[22px]">Foto struk</h1>
          <span className="w-14" aria-hidden />
        </div>
        <div className="px-4">{progress}</div>
      </div>

      <p className="absolute inset-x-10 bottom-[176px] text-center text-[13px] leading-[18px] text-[rgb(255_252_244/0.8)]">
        Pasin struk di dalam kotak. JARVIS baca item, harga, pajak, sama durasi meja.
      </p>

      <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+48px)] flex items-center justify-between px-8">
        <button type="button" onClick={onGallery} className="press flex w-16 flex-col items-center gap-1.5 text-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12">
            <Images size={22} strokeWidth={1.8} aria-hidden />
          </span>
          Galeri
        </button>
        <button
          type="button"
          onClick={shoot}
          aria-label="Jepret struk"
          className="press flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-white"
        >
          <span className="h-[60px] w-[60px] rounded-full bg-white" />
        </button>
        <button type="button" onClick={onManual} className="press flex w-16 flex-col items-center gap-1.5 text-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12">
            <PencilLine size={22} strokeWidth={1.8} aria-hidden />
          </span>
          Manual
        </button>
      </div>

      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${flash ? 'opacity-80' : 'opacity-0'}`}
      />
    </div>
  );
}
