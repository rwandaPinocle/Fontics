import type { MouseEvent, ReactNode } from 'react';
import { href, navigate, type Route } from '../router';

export function Link({ to, className, children, ...rest }: {
  to: Route;
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
}) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return (
    <a href={href(to)} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}
