import { Flower2, RotateCcw, Sparkles } from "lucide-react";
import { assetUrl } from "./asset-url";
import { GIFT_CONTENT } from "./gift-letter";

type LetterSheetProps = {
  onAdmireBox: () => void;
  onReplay: () => void;
};

/**
 * Tactile unfolded heirloom Burmese Christmas letter for Nang Mi Mi Lwin.
 * Mirrors the physical 3-panel tri-fold creases of the 3D letter that just unfolded,
 * featuring the botanical Khwar Pan watercolor crest, prose letter, original poem, and wax seal.
 */
export function LetterSheet({ onAdmireBox, onReplay }: LetterSheetProps) {
  const { letter, controls } = GIFT_CONTENT;

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-bg/58 px-3 py-3 backdrop-blur-xs sm:px-6 sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-label={letter.recipientFull}
    >
      <article className="letter-unfold letter-shell heirloom-paper relative flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-paper-gold/45">
        {/* Decorative inner antique-gold hairline frame */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-2.5 z-10 rounded-xl border border-paper-gold/35 sm:inset-3.5"
        />

        {/* Scrollable stationery body */}
        <div className="letter-scroll relative z-20 flex-1 overflow-y-auto px-6 py-7 sm:px-11 sm:py-10">
          {/* ===== TOP FOLD PANEL: Khwar Pan Botanical Crest & Heading ===== */}
          <header className="letter-panel-top flex flex-col items-center text-center">
            <img
              src={assetUrl("textures/khwar-pan-botanical.png")}
              alt="ခွာညိုပန်း"
              className="w-56 max-w-full select-none object-contain drop-shadow-sm sm:w-68"
              decoding="async"
            />

            <p className="mt-2 font-myanmar text-xs tracking-wide text-paper-muted">
              {letter.dateLine}
            </p>
            <h1 className="mt-1.5 font-myanmar text-xl font-semibold leading-snug text-paper-ink sm:text-2xl">
              {letter.recipientFull}
            </h1>
            <div className="mt-4 flex items-center gap-3 text-paper-gold/80" aria-hidden>
              <span className="h-px w-12 bg-paper-gold/45" />
              <Sparkles className="size-3.5" strokeWidth={1.6} />
              <span className="h-px w-12 bg-paper-gold/45" />
            </div>
          </header>

          {/* Subtle upper tri-fold paper crease */}
          <div className="fold-crease my-6" aria-hidden />

          {/* ===== CENTER FOLD PANEL: Intimate Letter & Healing Blessing ===== */}
          <section className="font-myanmar text-paper-ink">
            <p className="text-lg font-semibold text-paper-accent sm:text-xl">
              {letter.salutation}
            </p>

            <div className="letter-prose mt-4 space-y-5 text-paper-ink/95">
              {letter.openingParagraphs.map((paragraph, index) => (
                <p key={`open-${index}`}>{paragraph}</p>
              ))}
            </div>

            {/* Original Burmese Winter Poem — ဆောင်းခွာပန်း */}
            <aside className="my-7 rounded-xl border border-paper-gold/35 bg-paper/65 px-5 py-6 text-center shadow-xs sm:px-8 sm:py-7">
              <p className="text-xs font-medium tracking-wide text-paper-gold">
                {letter.poemTitle}
              </p>
              <div className="letter-poem-text mt-4 space-y-5 text-paper-accent">
                {letter.poemStanzas.map((stanza, sIdx) => (
                  <p key={`stanza-${sIdx}`} className="space-y-0.5">
                    {stanza.map((line, lIdx) => (
                      <span key={`line-${sIdx}-${lIdx}`} className="block">
                        {line}
                      </span>
                    ))}
                  </p>
                ))}
              </div>
            </aside>
          </section>

          {/* Subtle lower tri-fold paper crease */}
          <div className="fold-crease my-6" aria-hidden />

          {/* ===== BOTTOM FOLD PANEL: Birthday Memory, Quiet Truth & Signature ===== */}
          <footer className="letter-panel-bottom font-myanmar">
            <div className="letter-prose space-y-5 text-paper-ink/95">
              {letter.memoryParagraphs.map((paragraph, index) => (
                <p
                  key={`mem-${index}`}
                  className={
                    index === 1
                      ? "rounded-lg border-l-2 border-paper-accent/55 bg-paper-accent/5 py-3 pr-3 pl-4 font-medium text-paper-accent"
                      : undefined
                  }
                >
                  {paragraph}
                </p>
              ))}
            </div>

            <p className="letter-prose mt-6 border-t border-paper-gold/30 pt-5 text-paper-ink">
              {letter.closingBlessing}
            </p>

            {/* Sign-off & Sculpted Crimson Wax Seal */}
            <div className="mt-7 flex items-end justify-between gap-4 pb-1">
              <div className="wax-emblem flex size-13 shrink-0 items-center justify-center rounded-full border border-paper-gold/45">
                <span className="flex size-9 items-center justify-center rounded-full border border-gold/55 text-gold-bright">
                  <Sparkles className="size-4" strokeWidth={1.5} />
                </span>
              </div>

              <div className="text-right">
                <p className="text-xs leading-relaxed text-paper-muted sm:text-sm">
                  {letter.signOffLine}
                </p>
                <p className="mt-1 text-xl font-semibold text-paper-accent sm:text-2xl">
                  {letter.signature}
                </p>
              </div>
            </div>
          </footer>
        </div>

        {/* Sticky subtle footer controls to admire the 3D box & Khwar Pan or replay */}
        <div className="relative z-20 flex flex-col gap-2 border-t border-paper-gold/30 bg-paper-deep/90 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <button
            type="button"
            onClick={onAdmireBox}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-paper-accent px-5 py-2 font-myanmar text-sm font-medium text-paper transition-transform hover:brightness-110 active:scale-97"
          >
            <Flower2 className="size-4 shrink-0" strokeWidth={1.7} />
            <span>{controls.admireBox}</span>
          </button>

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-paper-gold/50 px-4 py-2 font-myanmar text-xs font-medium text-paper-muted transition-colors hover:border-paper-accent/50 hover:text-paper-accent active:scale-97 sm:text-sm"
          >
            <RotateCcw className="size-3.5 shrink-0" strokeWidth={1.7} />
            <span>{controls.replayUnwrap}</span>
          </button>
        </div>
      </article>
    </div>
  );
}
