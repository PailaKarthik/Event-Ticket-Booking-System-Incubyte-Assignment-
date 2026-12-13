import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";

type Position = { left: number; top: number; width: number; height: number };
type TourProps = {
  target: string; title: string; description: string; step: number; total: number;
  onNext: () => void; onClose: () => void;
};

export function Tour({ target, title, description, step, total, onNext, onClose }: TourProps) {
  const coach = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position>();
  const [coachHeight, setCoachHeight] = useState(210);

  useLayoutEffect(function () {
    const element = document.querySelector<HTMLElement>('[data-tour="' + target + '"]');
    if (!element) { setPosition(undefined); return; }

    const box = element.getBoundingClientRect();
    if (box.top < 110 || box.bottom > window.innerHeight - 18) element.scrollIntoView({ block: "center", behavior: "instant" });

    function measure() {
      const rect = element?.getBoundingClientRect();
      if (!rect) return;
      const top = Math.max(4, rect.top - 6);
      const left = Math.max(4, rect.left - 6);
      setPosition({
        top, left, width: Math.max(0, Math.min(window.innerWidth - 4, rect.right + 6) - left),
        height: Math.max(0, Math.min(window.innerHeight - 4, rect.bottom + 6) - top),
      });
      if (coach.current) setCoachHeight(coach.current.offsetHeight);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (coach.current) observer.observe(coach.current);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [target]);

  useEffect(function () { coach.current?.focus({ preventScroll: true }); }, [step]);
  useEffect(function () {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const width = Math.min(340, window.innerWidth - 24);
  const below = position ? position.top + position.height + 14 : 24;
  const fitsBelow = below + coachHeight <= window.innerHeight - 12;
  const top = Math.max(12, Math.min(window.innerHeight - coachHeight - 12, fitsBelow ? below : (position?.top ?? window.innerHeight) - coachHeight - 14));
  const left = Math.min(Math.max(position?.left ?? 12, 12), window.innerWidth - width - 12);

  return <div className="tour-layer">
    {position && position.width > 0 && position.height > 0 ?
      <div className="tour-spotlight" style={position} aria-hidden="true" /> :
      <div className="tour-shade" aria-hidden="true" />}
    <div className="tour-coach" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-description"
      tabIndex={-1} ref={coach} style={{ top, left, width }}>
      <div className="tour-kicker"><span>Quick tour · {step + 1} / {total}</span>
        <button type="button" className="icon-button" aria-label="Close tour" onClick={onClose}><X size={16} /></button></div>
      <h2 id="tour-title">{title}</h2>
      <p id="tour-description">{description}</p>
      <div className="dialog-actions">
        <button className="button button-small button-quiet" type="button" onClick={onClose}>Skip tour</button>
        <button className="button button-small button-primary" type="button" onClick={onNext}>{step + 1 === total ? "Got it" : "Next"}<ArrowRight size={16} /></button>
      </div>
    </div>
  </div>;
}
