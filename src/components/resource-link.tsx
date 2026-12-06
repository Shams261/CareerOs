import { resourceUrl } from '@/lib/validation';
import { linkProps } from '@/components/ui/button-class';
import { MUTED } from '@/components/ui/classes';
export function ResourceLink({
  url,
  children,
}: {
  url: string | null;
  children: React.ReactNode;
}) {
  if (!url || !resourceUrl.safeParse(url).success)
    return <span className={MUTED}>No valid link saved</span>;
  return (
    <a {...linkProps()} href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}
