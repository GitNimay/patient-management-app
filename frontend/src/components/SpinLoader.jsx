const SIZE = { xs: 12, sm: 18, md: 24, lg: 32 };

export default function SpinLoader({ size = 'md', label = 'Loading', className = '' }) {
  const iconSize = SIZE[size];
  const a11y = label
    ? { role: 'status', 'aria-live': 'polite', 'aria-label': label }
    : { 'aria-hidden': true };

  return (
    <span className={`spin-loader ${className}`.trim()} data-size={size} {...a11y}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2v4" />
        <path d="m16.2 7.8 2.9-2.9" />
        <path d="M18 12h4" />
        <path d="m16.2 16.2 2.9 2.9" />
        <path d="M12 18v4" />
        <path d="m4.9 19.1 2.9-2.9" />
        <path d="M2 12h4" />
        <path d="m4.9 4.9 2.9 2.9" />
      </svg>
    </span>
  );
}
