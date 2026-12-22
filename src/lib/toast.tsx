import { Toaster, toast as beuiToast } from '@/components/motion/animated-toast-stack';
import type { ToastOptions } from '@/components/motion/animated-toast-stack';
import { toastStore } from '@/components/motion/animated-toast-stack/toast-store';

/**
 * Toast level app, di atas store beUI (`AnimatedToastStack`).
 *
 *   import { toast } from '@/lib/toast';
 *   toast.success('Udah ditandain lunas.');
 *   toast.error(err.message);
 *
 * Tiap fungsi ngembaliin id; kirim balik lewat `{ id }` buat ngubah toast yang sama.
 * `<AppToaster />` dipasang sekali di `App.tsx`. Toast Santa (mode Natal) jalurnya
 * sendiri lewat `santaSays()` dan ga lewat sini.
 */
export const toast = {
  success: (text: string, options?: ToastOptions) => beuiToast.success(text, options),
  error: (text: string, options?: ToastOptions) => beuiToast.error(text, options),
  info: (text: string, options?: ToastOptions) => beuiToast.info(text, options),
  warning: (text: string, options?: ToastOptions) => beuiToast.warning(text, options),
  /** Tanpa ikon. */
  message: (text: string, options?: ToastOptions) => beuiToast.message(text, options),
  /** Muter terus sampai di-update lewat id yang sama. */
  loading: (text: string, options?: ToastOptions) => beuiToast.loading(text, options),
  /** Tutup satu toast, atau semua kalau tanpa id. */
  dismiss: (id?: string) => toastStore.dismiss(id),
};

const TOP = 'calc(env(safe-area-inset-top) + 12px)';
const LABELS = { dismiss: 'Tutup notifikasi', region: 'Notifikasi' };

/** Tumpukan toast global: turun dari atas, di atas semua panel. */
export function AppToaster() {
  return (
    <Toaster
      position="top-center"
      duration={3200}
      offset={{ top: TOP }}
      mobileOffset={{ top: TOP }}
      labels={LABELS}
      classNames={{ root: 'font-sans' }}
    />
  );
}
