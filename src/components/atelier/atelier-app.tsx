import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { BookOpen, Gift, RotateCcw, Volume2, VolumeX, ZoomIn, ZoomOut } from "lucide-react";
import { assetUrl } from "./asset-url";
import {
  playCloseWrap,
  playLidLift,
  playPaperUnfold,
  playRibbonUntie,
  playWinterChime,
} from "./audio";
import { GIFT_CONTENT } from "./gift-letter";
import type { GiftPhase } from "./gift-stage";
import { LetterSheet } from "./letter-sheet";
import { Snowfield } from "./snowfield";

const GiftStage = lazy(() => import("./gift-stage"));

const STAGE_ORDER: Array<"untying" | "opening" | "unfolding"> = [
  "untying",
  "opening",
  "unfolding",
];

export function AtelierApp() {
  const [phase, setPhase] = useState<GiftPhase>("idle");
  const [sound, setSound] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [zoomStepSignal, setZoomStepSignal] = useState({ seq: 0, delta: 0 });

  const nudgeZoom = useCallback((delta: number) => {
    setZoomStepSignal((prev) => ({ seq: prev.seq + 1, delta }));
  }, []);

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const onReady = useCallback(() => setReady(true), []);

  const startUnwrap = useCallback(() => {
    setPhase((current) => {
      if (current !== "idle") return current;
      if (sound) playRibbonUntie();
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(14);
      return "untying";
    });
  }, [sound]);

  const handlePhaseAdvance = useCallback(
    (next: GiftPhase) => {
      setPhase(next);
      if (!sound) return;
      if (next === "opening") {
        playLidLift();
      } else if (next === "unfolding") {
        playPaperUnfold();
      } else if (next === "reading") {
        playWinterChime();
      }
    },
    [sound],
  );

  const handleBoxClick = useCallback(() => {
    if (phase === "idle") {
      startUnwrap();
    }
  }, [phase, startUnwrap]);

  const handleReplay = useCallback(() => {
    if (sound) playCloseWrap();
    setPhase("idle");
  }, [sound]);

  const isAnimating = phase === "untying" || phase === "opening" || phase === "unfolding";
  const activeStageIndex = isAnimating ? STAGE_ORDER.indexOf(phase) : -1;
  const activeCaption = isAnimating ? GIFT_CONTENT.stageCaptions[phase] : null;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-bg text-fg">
      {/* Festive Christmas red pine-and-gold backdrop (subpath-safe across root & GitHub Pages) */}
      <picture className="pointer-events-none absolute inset-0 block h-full w-full select-none" aria-hidden>
        <source media="(min-width: 640px)" srcSet={assetUrl("textures/christmas-bg-desktop.jpg")} />
        <img
          src={assetUrl("textures/christmas-bg-mobile.jpg")}
          alt=""
          className="h-full w-full object-cover object-top"
          decoding="async"
        />
      </picture>
      <div className="room-scrim absolute inset-0" />

      {/* Full-bleed 3D Gift & Realistic Khwar Pan Stage */}
      <div className="absolute inset-0 z-10">
        {mounted ? (
          <Suspense fallback={null}>
            <GiftStage
              phase={phase}
              reduced={reduced}
              zoomStepSignal={zoomStepSignal}
              onPhaseAdvance={handlePhaseAdvance}
              onBoxClick={handleBoxClick}
              onReady={onReady}
            />
          </Suspense>
        ) : null}
      </div>

      {/* Gentle winter snow drift above the stage */}
      <div className="pointer-events-none absolute inset-0 z-15">
        <Snowfield reduced={reduced} />
      </div>

      {/* Minimal Floating Chrome Overlay (never crowds the 3D gift box) */}
      <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between">
        {/* Top bar */}
        <header className="safe-pt px-5 sm:px-8">
          <div className="mx-auto flex w-full max-w-5xl items-start justify-between">
            <div className="glass-pill pointer-events-auto rounded-2xl px-3.5 py-2">
              <p className="font-display text-2xl leading-none text-fg sm:text-3xl">
                {GIFT_CONTENT.brandTop}
              </p>
              <p className="brand-sub-text mt-1 tracking-brand text-gold">
                {GIFT_CONTENT.brandSub}
              </p>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <button
                type="button"
                className="glass-pill flex size-11 items-center justify-center rounded-full text-fg transition-colors hover:border-gold/50"
                aria-label={sound ? "အသံပိတ်မယ်" : "အသံဖွင့်မယ်"}
                aria-pressed={sound}
                onClick={() => setSound((v) => !v)}
              >
                {sound ? (
                  <Volume2 className="size-5" strokeWidth={1.5} />
                ) : (
                  <VolumeX className="size-5 text-muted" strokeWidth={1.5} />
                )}
              </button>

              {phase === "inspecting" ? (
                <div className="rise flex flex-col gap-2">
                  <button
                    type="button"
                    className="glass-pill flex size-11 items-center justify-center rounded-full text-fg transition-transform hover:border-gold/60 active:scale-95"
                    aria-label="အနီးကပ်ကြည့်မယ်"
                    onClick={() => nudgeZoom(-0.22)}
                  >
                    <ZoomIn className="size-5" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    className="glass-pill flex size-11 items-center justify-center rounded-full text-fg transition-transform hover:border-gold/60 active:scale-95"
                    aria-label="အဝေးကကြည့်မယ်"
                    onClick={() => nudgeZoom(0.22)}
                  >
                    <ZoomOut className="size-5" strokeWidth={1.6} />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Bottom floating invitation / animation whisper / inspection dock */}
        <div className="safe-pb px-4 sm:px-6">
          <div className="mx-auto flex w-full max-w-md flex-col items-center">
            {phase === "idle" ? (
              <section key="idle-card" className="rise pointer-events-auto w-full text-center">
                <p
                  className={`glass-pill mb-2.5 inline-block rounded-full px-3.5 py-1 font-myanmar text-xs text-fg/95 transition-opacity duration-500 ${
                    ready ? "opacity-100" : "opacity-0"
                  }`}
                >
                  {GIFT_CONTENT.dragHint}
                </p>

                <div className="glass-panel rounded-3xl px-5 py-5 sm:px-7 sm:py-6">
                  <p className="font-myanmar text-xs font-medium tracking-wide text-gold">
                    {GIFT_CONTENT.arrivalEyebrow}
                  </p>
                  <h1 className="mt-1.5 font-myanmar text-xl font-semibold leading-snug text-fg sm:text-2xl">
                    {GIFT_CONTENT.arrivalTitle}
                  </h1>
                  <p className="mt-2 font-myanmar text-xs leading-relaxed text-muted sm:text-sm">
                    {GIFT_CONTENT.arrivalWhisper}
                  </p>

                  <button
                    type="button"
                    className="btn-gold mt-4 font-myanmar text-sm sm:text-base"
                    onClick={startUnwrap}
                  >
                    <Gift className="size-4 shrink-0" strokeWidth={1.9} />
                    <span>{GIFT_CONTENT.openButtonLabel}</span>
                  </button>
                </div>
              </section>
            ) : null}

            {isAnimating && activeCaption ? (
              <section
                key={phase}
                className="rise glass-panel pointer-events-none w-full rounded-3xl px-5 py-4 text-center"
              >
                <div className="mb-2.5 flex justify-center gap-2" aria-hidden>
                  {STAGE_ORDER.map((step, idx) => (
                    <span
                      key={step}
                      className={`h-1 rounded-full transition-all duration-500 ${
                        idx <= activeStageIndex ? "w-10 bg-gold" : "w-5 bg-line"
                      }`}
                    />
                  ))}
                </div>
                <p className="font-myanmar text-base font-medium text-fg sm:text-lg">
                  {activeCaption.title}
                </p>
                <p className="mt-1 font-myanmar text-xs text-muted sm:text-sm">
                  {activeCaption.detail}
                </p>
              </section>
            ) : null}

            {phase === "inspecting" ? (
              <section key="inspect-dock" className="rise pointer-events-auto w-full text-center">
                <p className="glass-pill mb-2.5 inline-block rounded-full px-3.5 py-1 font-myanmar text-xs text-fg/95">
                  {GIFT_CONTENT.controls.inspectHint}
                </p>
                <div className="glass-panel flex flex-col gap-2 rounded-3xl p-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    className="btn-gold flex-1 font-myanmar text-sm"
                    onClick={() => setPhase("reading")}
                  >
                    <BookOpen className="size-4 shrink-0" strokeWidth={1.8} />
                    <span>{GIFT_CONTENT.controls.readLetter}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-ghost glass-pill shrink-0 font-myanmar text-xs sm:text-sm"
                    onClick={handleReplay}
                  >
                    <RotateCcw className="size-4 shrink-0" strokeWidth={1.6} />
                    <span>{GIFT_CONTENT.controls.replayUnwrap}</span>
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>

      {/* Unfolded Heirloom Burmese Letter Overlay */}
      {phase === "reading" ? (
        <LetterSheet
          onAdmireBox={() => setPhase("inspecting")}
          onReplay={handleReplay}
        />
      ) : null}

      {/* Gentle initial arrival veil while WebGL initializes */}
      <div
        className={`veil pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-bg ${
          ready ? "veil-out" : ""
        }`}
        aria-hidden={ready}
      >
        <p className="font-display text-5xl leading-none text-fg">{GIFT_CONTENT.brandTop}</p>
        <p className="mt-3 text-xs tracking-brand text-gold/85">{GIFT_CONTENT.brandSub}</p>
        <span className="mt-6 h-px w-24 bg-gold/80" />
      </div>
    </main>
  );
}
