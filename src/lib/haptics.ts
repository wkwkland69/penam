/**
 * Getar halus. Android/Chrome: navigator.vibrate. iPhone (Safari iOS 18+) ga punya vibrate,
 * tapi ngeklik <input type="checkbox" switch> lewat label bikin Taptic Engine "tik".
 * Di iOS lama / desktop ini diem aja, ga error.
 */
type Kind = 'tick' | 'impact' | 'success' | 'error';

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

function iosTick() {
  try {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  } catch {
    // ga didukung, cuekin
  }
}

const PATTERN: Record<Kind, number | number[]> = {
  tick: 6,
  impact: 16,
  success: [10, 70, 22],
  error: [24, 45, 24, 45, 24],
};
/** Jeda antar "tik" di iPhone buat pola yang lebih dari sekali getar. */
const IOS_TICKS: Record<Kind, number[]> = {
  tick: [0],
  impact: [0],
  success: [0, 110],
  error: [0, 90, 180],
};

export function haptic(kind: Kind = 'tick') {
  if (canVibrate) {
    try {
      navigator.vibrate(PATTERN[kind]);
    } catch {
      // abaikan
    }
    return;
  }
  for (const delay of IOS_TICKS[kind]) {
    if (delay === 0) iosTick();
    else window.setTimeout(iosTick, delay);
  }
}
