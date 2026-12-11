
import Link from 'next/link';

type BrandProps = {
  href?: string;
};

export function Brand({ href = '/' }: BrandProps) {
  return (
    <Link
      href={href}
      aria-label="Ristorly home"
      className="inline-flex items-center gap-2 font-semibold tracking-tight text-ink"
    >
      <span
        className="flex h-8 w-8 items-center justify-center rounded-lg bg-success text-sm font-bold text-white"
        aria-hidden="true"
      >
        R
      </span>
      <span className="text-lg">Ristorly</span>
    </Link>
  );
}