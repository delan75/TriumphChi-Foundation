import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { cn } from './cn';

export interface BrandLogoProps {
  as?: 'div' | 'span';
  src?: string;
  alt?: string;
  className?: string;
  fallbackClassName?: string;
  iconClassName?: string;
}

export function BrandLogo({
  as: Component = 'span',
  src = '/logo.png',
  alt = '',
  className = 'h-10 w-10 shrink-0 rounded-md object-contain',
  fallbackClassName = 'grid h-10 w-10 shrink-0 place-items-center rounded-md bg-foundation-600 text-white shadow-xs',
  iconClassName = 'h-5 w-5',
}: BrandLogoProps) {
  const [hasError, setHasError] = useState(false);

  if (!hasError && src) {
    return (
      <img
        src={src}
        alt={alt}
        className={cn('shrink-0 object-contain', className)}
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <Component className={cn('shrink-0', fallbackClassName)}>
      <ShieldCheck className={cn(iconClassName)} aria-hidden="true" />
    </Component>
  );
}
