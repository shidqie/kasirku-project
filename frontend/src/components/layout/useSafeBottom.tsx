import { useEffect, useState } from "react";

const FALLBACK_IPHONE_INDICATOR = 20; // tinggi area home indicator iPhone (px)

export function useSafeBottom() {
  const [px, setPx] = useState(0);

  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom)";
    document.body.appendChild(probe);

    const measure = () => {
      const real = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
      if (real > 0) {
        setPx(real);
        return;
      }
      // Emulator / browser desktop yang meniru iPhone berponi: env() = 0
      const isIphone = /iPhone/i.test(navigator.userAgent);
      const tallScreen = Math.max(window.screen.width, window.screen.height) >= 812;
      setPx(isIphone && tallScreen ? FALLBACK_IPHONE_INDICATOR : 0);
    };

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      probe.remove();
    };
  }, []);

  return px;
}