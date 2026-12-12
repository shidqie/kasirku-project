interface ButtonAnimationsProps {
  /** Durasi hover, naik, dan tekan (ms). Untuk yang lebih kalem, pakai 200. */
  fast?: number;
  /** Durasi gerakan ikon (ms). Untuk yang lebih kalem, pakai 400. */
  slow?: number;
}

const rules = `
.btn-base { transition-duration: var(--btn-d1); }

.btn-ic { transition: transform var(--btn-d2) cubic-bezier(0.34, 1.56, 0.64, 1); }

button:not(:disabled):hover .btn-ic[data-anim="rot"] { transform: rotate(90deg); }
button:not(:disabled):hover .btn-ic[data-anim="tilt"] { transform: rotate(-20deg); }
button:not(:disabled):hover .btn-ic[data-anim="up"] { transform: translateY(-2px); }
button:not(:disabled):hover .btn-ic[data-anim="grow"] { transform: scale(1.25); }
button:not(:disabled):hover .btn-ic[data-anim="dup"] { transform: translate(2px, -2px) scale(1.1); }
button:not(:disabled):hover .btn-ic[data-anim="out"] { transform: translateX(3px); }

button:not(:disabled):hover .btn-ic[data-anim="shake"] { animation: btn-shake var(--btn-d2) ease-in-out; }
button:not(:disabled):hover .btn-ic[data-anim="bounce"] { animation: btn-bounce var(--btn-d2) ease-out; }
button:not(:disabled):hover .btn-ic[data-anim="spin"] { animation: btn-spin var(--btn-d2) linear; }
button:not(:disabled):hover .btn-ic[data-anim="peek"] { animation: btn-peek var(--btn-d2) ease-in-out; }
button:not(:disabled):hover .btn-ic[data-anim="in"] { animation: btn-slidein var(--btn-d2) ease-out; }
button:not(:disabled):hover .btn-ic[data-anim="scan"] { animation: btn-scan var(--btn-d2) ease-in-out; }
button:not(:disabled):hover .btn-ic[data-anim="squeeze"] { animation: btn-squeeze var(--btn-d2) ease-in-out; }
button:not(:disabled):hover .btn-ic[data-anim="ring"] { animation: btn-ring var(--btn-d2) ease-in-out; }

.btn-pop { animation: btn-pop var(--btn-d2) cubic-bezier(0.34, 1.56, 0.64, 1); }

@keyframes btn-shake {
  0%, 100% { transform: rotate(0); }
  25% { transform: rotate(-14deg); }
  75% { transform: rotate(14deg); }
}
@keyframes btn-ring {
  0%, 100% { transform: scale(1) rotate(0); }
  30% { transform: scale(1.2) rotate(-12deg); }
  60% { transform: scale(1.2) rotate(12deg); }
}
@keyframes btn-bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(4px); }
}
@keyframes btn-peek {
  0%, 100% { transform: scaleY(1); }
  40%, 60% { transform: scaleY(0.15); }
}
@keyframes btn-slidein {
  0% { transform: translateX(6px); opacity: 0; }
  100% { transform: translateX(0); opacity: 1; }
}
@keyframes btn-scan {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.25); }
}
@keyframes btn-squeeze {
  0%, 100% { transform: scaleX(1); }
  50% { transform: scaleX(0.6); }
}
@keyframes btn-spin {
  to { transform: rotate(360deg); }
}
@keyframes btn-pop {
  0% { transform: scale(0); }
  100% { transform: scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .btn-ic { transition: none; }
  button .btn-ic { transform: none !important; animation: none !important; }
  .btn-pop { animation: none; }
}
`;

/**
 * Pasang satu kali di root aplikasi (App.tsx atau main.tsx):
 *   <ButtonAnimations />
 * Menggantikan button-animations.css, jadi tidak perlu menempel apa pun ke index.css.
 */
export function ButtonAnimations({ fast = 150, slow = 300 }: ButtonAnimationsProps) {
  const css = `:root { --btn-d1: ${fast}ms; --btn-d2: ${slow}ms; }${rules}`;
  return <style data-button-animations dangerouslySetInnerHTML={{ __html: css }} />;
}