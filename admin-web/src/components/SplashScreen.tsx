import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

interface SplashScreenProps {
  /** true once the app finished its real loading work */
  ready: boolean;
  /** called after the bar reaches 100% and the fade-out animation ends */
  onFinished: () => void;
  /** minimum time (ms) the splash stays visible so the animation can be enjoyed */
  minDurationMs?: number;
}

const STATUS_STEPS: Array<{ at: number; text: string }> = [
  { at: 0, text: "جارٍ تشغيل منصة جيبلي..." },
  { at: 18, text: "التحقق من الجلسة والصلاحيات..." },
  { at: 38, text: "مزامنة الطلبات والمناديب..." },
  { at: 58, text: "تحميل المحافظ والإحصائيات..." },
  { at: 78, text: "تجهيز لوحة التحكم..." },
  { at: 97, text: "تم التوصيل! أهلاً بك 🎉" },
];

export function SplashScreen({ ready, onFinished, minDurationMs = 1900 }: SplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const readyRef = useRef(ready);
  const progressRef = useRef(0);
  const finishedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);

  readyRef.current = ready;
  onFinishedRef.current = onFinished;

  useEffect(() => {
    const start = performance.now();
    let last = start;
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 16.67; // frame-normalised delta
      last = now;
      const elapsed = now - start;
      let p = progressRef.current;

      if (readyRef.current && elapsed >= minDurationMs) {
        // real work done → accelerate smoothly to the finish line
        p = Math.min(100, p + 2.4 * dt);
      } else {
        // ease toward 90% while waiting (never stalls completely)
        const target = readyRef.current ? 96 : 90;
        p = p + (target - p) * 0.018 * dt;
      }

      progressRef.current = p;
      setProgress(p);

      if (p >= 100) {
        if (!finishedRef.current) {
          finishedRef.current = true;
          window.setTimeout(() => setLeaving(true), 280);
          window.setTimeout(() => onFinishedRef.current(), 280 + 600);
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [minDurationMs]);

  const pct = Math.round(progress);
  const status = [...STATUS_STEPS].reverse().find((s) => pct >= s.at)?.text ?? STATUS_STEPS[0].text;
  const arrived = pct >= 100;

  return (
    <div className={`jsplash ${leaving ? "is-leaving" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="جارٍ تحميل منصة جيبلي">
      <div className="jsplash-glow jsplash-glow-a" />
      <div className="jsplash-glow jsplash-glow-b" />
      <div className="jsplash-grid" />

      <div className="jsplash-center">
        <div className="jsplash-logo-wrap">
          <div className="jsplash-logo-halo" />
          <img src="/jeebli-logo.png" alt="جيبلي JEEBLI" className="jsplash-logo" draggable={false} />
          <div className="jsplash-logo-shine" />
        </div>

        <div className="jsplash-tagline">
          منصة التوصيل الأسرع — <span>JEEBLI Delivery</span>
        </div>

        {/* Road progress bar with the riding motorcycle */}
        <div className="jsplash-road-wrap" dir="ltr">
          <div className="jsplash-road">
            <div className="jsplash-road-lane" />
            <div className="jsplash-road-fill" style={{ width: `${progress}%` }}>
              <div className="jsplash-road-fill-shimmer" />
            </div>
          </div>

          <div className={`jsplash-pin ${arrived ? "is-arrived" : ""}`}>
            <MapPin size={26} strokeWidth={2.4} />
          </div>

          <div className="jsplash-rider" style={{ left: `${progress}%` }}>
            <div className="jsplash-speedlines">
              <span />
              <span />
              <span />
            </div>
            <div className="jsplash-dust">
              <i />
              <i />
              <i />
            </div>
            <img src="/jeebli-bike.png" alt="" className="jsplash-bike" draggable={false} />
          </div>
        </div>

        <div className="jsplash-meta">
          <span key={status} className="jsplash-status">
            {status}
          </span>
          <span className="jsplash-pct" dir="ltr">
            {pct}%
          </span>
        </div>
      </div>

      <div className="jsplash-footer">© {new Date().getFullYear()} جيبلي لخدمات التوصيل واللوجستيات</div>
    </div>
  );
}
