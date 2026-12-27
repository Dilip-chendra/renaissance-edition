import { useEffect, useRef, type RefObject } from 'react';
import { ASSETS, EDITORIAL_NOTES } from '../lib/editionLogic';

interface ClosingSectionProps {
  sectionRef: RefObject<HTMLElement | null>;
  frontCloudRef: RefObject<HTMLImageElement | null>;
  backCloudRef: RefObject<HTMLImageElement | null>;
}

export function ClosingSection({
  sectionRef,
  frontCloudRef,
  backCloudRef,
}: ClosingSectionProps) {
  const revealRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = revealRefs.current.filter((el): el is HTMLElement => el !== null);

    if (prefersReduced) {
      nodes.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.2 }
    );

    nodes.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="edition-after"
      style={{
        position: 'relative',
        zIndex: 20,
        backgroundColor: 'var(--red)',
        color: 'var(--bone)',
        overflowX: 'clip',
      }}
    >
      {/* Back cloud layer: width max(140vw, 1400px), raised 70%, mirrored, 92% opacity */}
      <img
        ref={backCloudRef}
        src={ASSETS.clouds}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          width: 'max(140vw, 1400px)',
          maxWidth: 'none',
          height: 'auto',
          transform: 'translate3d(-50%, -70%, 0) scaleX(-1)',
          opacity: 0.92,
          pointerEvents: 'none',
          userSelect: 'none',
          willChange: 'transform',
        }}
      />

      {/* Front cloud layer: width max(112vw, 1100px), raised 52% */}
      <img
        ref={frontCloudRef}
        src={ASSETS.clouds}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          width: 'max(112vw, 1100px)',
          maxWidth: 'none',
          height: 'auto',
          transform: 'translate3d(-50%, -52%, 0)',
          pointerEvents: 'none',
          userSelect: 'none',
          willChange: 'transform',
        }}
      />

      {/* Statement block */}
      <div
        style={{
          position: 'relative',
          paddingTop: 'clamp(180px, 26vw, 380px)',
          paddingLeft: 'var(--pad)',
          paddingRight: 'var(--pad)',
          paddingBottom: 'clamp(48px, 6vw, 88px)',
        }}
      >
        <p
          ref={(el) => {
            revealRefs.current[0] = el;
          }}
          className="reveal-item"
          style={{
            margin: 0,
            fontSize: '13px',
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            fontWeight: 400,
            color: 'var(--bone)',
          }}
        >
          THE EDITION
        </p>

        <h2
          ref={(el) => {
            revealRefs.current[1] = el;
          }}
          className="reveal-item font-display"
          style={{
            margin: '28px 0 0 0',
            fontSize: 'clamp(36px, 5.6vw, 92px)',
            lineHeight: 1.02,
            letterSpacing: '-0.015em',
            maxWidth: '19ch',
            color: 'var(--bone)',
            fontWeight: 400,
          }}
        >
          Composed like a commission from 1526. Finished in an afternoon in{' '}
          <em>2026.</em>
        </h2>

        <div
          className="notes-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 'clamp(24px, 3vw, 56px)',
            marginTop: 'clamp(72px, 9vw, 140px)',
          }}
        >
          {EDITORIAL_NOTES.map((note, idx) => (
            <article
              key={note.numeral}
              ref={(el) => {
                revealRefs.current[2 + idx] = el;
              }}
              className="reveal-item"
              style={{
                borderTop: '1px solid var(--bone)',
                paddingTop: '20px',
              }}
            >
              <p
                style={{
                  margin: 0,
                  fontSize: '13px',
                  letterSpacing: '0.14em',
                  color: 'var(--bone)',
                }}
              >
                {note.numeral}
              </p>
              <h3
                className="font-display"
                style={{
                  margin: '14px 0 0 0',
                  fontSize: 'clamp(24px, 2.2vw, 34px)',
                  lineHeight: 1.08,
                  color: 'var(--bone)',
                  fontWeight: 400,
                }}
              >
                {note.heading}
              </h3>
              <p
                style={{
                  margin: '14px 0 0 0',
                  fontSize: '16px',
                  lineHeight: 1.5,
                  maxWidth: '34ch',
                  color: 'var(--bone)',
                }}
              >
                {note.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
