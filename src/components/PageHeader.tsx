import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function PageHeader({
  title,
  subtitle,
  right,
  back = true,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  back?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <>
    <header className="safe-top flex items-center gap-1 px-2 pb-2 pt-3">
      {back && (
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink active:bg-ink/5"
          aria-label="Balik"
        >
          <ChevronLeft size={20} />
        </button>
      )}
      <div className={`min-w-0 flex-1 ${back ? 'pl-0.5' : 'pl-2'}`}>
        <h1 className="truncate text-[0.95rem] font-bold leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-[0.7rem] text-soft">{subtitle}</p>}
      </div>
      {right}
    </header>
    <div className="p6-garland" aria-hidden="true" />
    </>
  );
}
