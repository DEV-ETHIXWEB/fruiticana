/** The agency credit: a small Ethixweb logo, in the footer and at the foot of both help panels. */
export function PoweredBy({ label, className = "" }: { label: string; className?: string }) {
  return (
    <a
      href="https://www.ethixweb.com"
      target="_blank"
      rel="noopener noreferrer"
      data-qa-i18n-skip
      data-track="Ethixweb credit"
      className={`inline-flex min-h-8 items-center gap-2 text-[0.75rem] whitespace-nowrap text-ink/75 transition-opacity hover:opacity-75 ${className}`}
    >
      {label}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/ethixweb.svg" alt="Ethixweb" width={71} height={12} className="h-3 w-auto max-w-none" />
    </a>
  );
}
