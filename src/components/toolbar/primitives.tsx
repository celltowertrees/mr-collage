import { forwardRef, useImperativeHandle, type ReactNode } from 'react';
import { usePopupMenu } from './usePopupMenu';

// Building blocks shared by every toolbar section.

export type ToolButtonVariant = 'icon' | 'pill' | 'accent';

interface ToolButtonProps {
  onClick: () => void;
  title: string;
  variant?: ToolButtonVariant;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export const ToolButton = forwardRef<HTMLButtonElement, ToolButtonProps>(function ToolButton(
  { onClick, title, variant = 'icon', active, danger, disabled, className, children },
  ref
) {
  const classes = [
    'toolbar-btn',
    variant === 'pill' && 'toolbar-pill-btn',
    variant === 'accent' && 'toolbar-pill-btn toolbar-accent-btn',
    active && 'active',
    danger && 'danger',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} className={classes} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
});

export interface PopupMenuHandle {
  close: () => void;
}

interface PopupMenuProps {
  title: string;
  trigger: ReactNode;
  triggerVariant?: ToolButtonVariant;
  popupClassName?: string;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}

// Toolbar dropdown menu: renders a trigger button and a fixed-position menu
// panel directly beneath it, closing on outside click or via `close()`.
export const PopupMenu = forwardRef<PopupMenuHandle, PopupMenuProps>(function PopupMenu(
  { title, trigger, triggerVariant = 'icon', popupClassName, onOpen, children },
  ref
) {
  const menu = usePopupMenu();
  useImperativeHandle(ref, () => ({ close: menu.close }), [menu.close]);

  const handleToggle = () => {
    if (menu.toggle()) onOpen?.();
  };

  return (
    <div className="toolbar-menu">
      <ToolButton
        ref={menu.buttonRef}
        variant={triggerVariant}
        onClick={handleToggle}
        title={title}
        active={!!menu.pos}
      >
        {trigger}
      </ToolButton>
      {menu.pos && (
        <div
          ref={menu.menuRef}
          className={['toolbar-menu-popup', popupClassName].filter(Boolean).join(' ')}
          role="menu"
          style={{ top: menu.pos.top, left: menu.pos.left }}
        >
          {children(menu.close)}
        </div>
      )}
    </div>
  );
});

interface PopupMenuItemProps {
  onClick: () => void;
  active?: boolean;
  className?: string;
  title?: string;
  children: ReactNode;
}

export function PopupMenuItem({ onClick, active, className, title, children }: PopupMenuItemProps) {
  const classes = ['toolbar-menu-item', active && 'active', className].filter(Boolean).join(' ');
  return (
    <button role="menuitem" className={classes} onClick={onClick} title={title}>
      {children}
    </button>
  );
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

export function SliderField({ label, value, min, max, step, display, onChange }: SliderFieldProps) {
  return (
    <label className="toolbar-field">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="toolbar-value">{display}</span>
    </label>
  );
}
