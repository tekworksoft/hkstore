import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react';
import { Link, LinkProps } from 'react-router';
import { Icon, IconName } from './Icon';

type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface Common {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  iconOnly?: boolean;
  children?: ReactNode;
}

export function buttonClass({ variant = 'primary', size = 'md', block, iconOnly }: Pick<Common, 'variant' | 'size' | 'block' | 'iconOnly'>, extra?: string) {
  return ['btn', variant !== 'primary' && `btn-${variant}`, size !== 'md' && `btn-${size}`, block && 'btn-block', iconOnly && 'btn-icon', extra].filter(Boolean).join(' ');
}

function Content({ icon, iconRight, children, loading, size }: Common & { loading?: boolean }) {
  const iconSize = size === 'sm' ? 16 : 18;
  return (
    <>
      {loading ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={iconSize} />}
      {children}
      {iconRight && !loading && <Icon name={iconRight} size={iconSize} />}
    </>
  );
}

export interface ButtonProps extends Common, ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, block, icon, iconRight, iconOnly, loading, children, className, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass({ variant, size, block, iconOnly }, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <Content icon={icon} iconRight={iconRight} loading={loading} size={size}>
        {children}
      </Content>
    </button>
  );
});

export function ButtonLink({ variant, size, block, icon, iconRight, iconOnly, children, className, ...rest }: Common & LinkProps) {
  return (
    <Link className={buttonClass({ variant, size, block, iconOnly }, className)} {...rest}>
      <Content icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Content>
    </Link>
  );
}
