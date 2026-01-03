/**
 * Icon Component - Unified icon wrapper for HugeIcons
 * Provides consistent styling, sizing, and accessibility
 */

import { memo } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { getIcon } from './iconMap';

export type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface IconProps {
    /** Material icon name (for backward compatibility) or HugeIcon name */
    name: string;
    /** Icon size preset */
    size?: IconSize;
    /** Stroke width for the icon */
    strokeWidth?: number;
    /** Custom size in pixels (overrides size preset) */
    customSize?: number;
    /** Additional CSS classes */
    className?: string;
    /** Accessibility label */
    'aria-label'?: string;
    /** Whether icon is decorative (hides from screen readers) */
    'aria-hidden'?: boolean;
    /** Animation class */
    spin?: boolean;
    /** Custom color (inherits from parent by default) */
    color?: string;
}

// Size presets in pixels
const SIZE_MAP: Record<IconSize, number> = {
    xs: 14,
    sm: 16,
    md: 20,
    lg: 24,
    xl: 32,
};

/**
 * Icon component with consistent styling
 * Maps Material icon names to HugeIcons for backward compatibility
 */
export const Icon = memo<IconProps>(({
    name,
    size = 'md',
    strokeWidth = 1.5,
    customSize,
    className = '',
    'aria-label': ariaLabel,
    'aria-hidden': ariaHidden,
    spin = false,
    color,
}) => {
    const iconData = getIcon(name);
    const iconSize = customSize ?? SIZE_MAP[size];

    const combinedClassName = [
        'icon',
        `icon-${size}`,
        spin && 'icon-spin',
        className,
    ].filter(Boolean).join(' ');

    return (
        <span
            className={combinedClassName}
            role={ariaHidden ? 'presentation' : undefined}
            aria-label={ariaLabel}
            aria-hidden={ariaHidden ?? !ariaLabel}
        >
            <HugeiconsIcon
                icon={iconData}
                size={iconSize}
                strokeWidth={strokeWidth}
                color={color ?? 'currentColor'}
            />
        </span>
    );
});

Icon.displayName = 'Icon';

/**
 * Direct HugeIcon render for when you have the icon data
 */
export const DirectIcon = memo<{
    icon: IconSvgElement;
    size?: IconSize;
    strokeWidth?: number;
    className?: string;
    'aria-label'?: string;
}>(({ icon, size = 'md', strokeWidth = 1.5, className = '', 'aria-label': ariaLabel }) => {
    const iconSize = SIZE_MAP[size];

    return (
        <span className={`icon icon-${size} ${className}`} aria-label={ariaLabel}>
            <HugeiconsIcon
                icon={icon}
                size={iconSize}
                strokeWidth={strokeWidth}
                color="currentColor"
            />
        </span>
    );
});

DirectIcon.displayName = 'DirectIcon';

export type { IconSvgElement };
export default Icon;
