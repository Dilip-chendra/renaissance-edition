export function EditionHeader() {
  const handleTopClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      className="intro-fade"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '20px var(--pad)',
        zIndex: 10,
        pointerEvents: 'none',
      }}
    >
      <a
        href="#top"
        onClick={handleTopClick}
        className="brand-mark"
        style={{ pointerEvents: 'auto' }}
        aria-label="The Renaissance Edition, back to top"
      >
        R/E
      </a>

      <a
        href="mailto:editions@therenaissanceedition.com"
        className="contact-pill"
        style={{ pointerEvents: 'auto' }}
        aria-label="Contact The Renaissance Edition"
      >
        <span className="contact-pill-label">Contact</span>
        <span className="contact-pill-arrow" aria-hidden="true">
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M2.5 9.5L9.5 2.5M9.5 2.5H3.75M9.5 2.5V8.25"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="square"
            />
          </svg>
        </span>
      </a>
    </header>
  );
}
