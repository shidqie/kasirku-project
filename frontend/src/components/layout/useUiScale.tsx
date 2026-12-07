import { useEffect, useState } from "react";

const BASE_WIDTH = 390; // desain acuan (iPhone 14/15)
const MIN_SCALE = 0.8; // layar ~320px
const MAX_SCALE = 1.05; // layar besar / tablet / desktop
const MAX_WIDTH = 480; // lebar efektif maksimum untuk perhitungan

function calc() {
  if (typeof window === "undefined") return 1;
  const w = Math.min(window.innerWidth, MAX_WIDTH);
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, w / BASE_WIDTH));
}

export function useUiScale() {
  const [scale, setScale] = useState(calc);

  useEffect(() => {
    const update = () => setScale(calc());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return scale;
}