/**
 * Composed/custom classroom-control icons for concepts @tailgrids/icons has no
 * coverage for at all (verified via `Object.keys(require('@tailgrids/icons'))`
 * - no wifi/screenshare/eraser/sidebar/loader/PiP/off-variant icons exist).
 * Built to match tailgrids' own SVG convention: 24x24 viewBox, currentColor
 * stroke, strokeWidth 1.5, round caps/joins, size prop default 24.
 */
import * as React from "react";

type IconProps = React.SVGProps<SVGSVGElement> & { size?: number | string };

function withSlash(paths: React.ReactNode) {
    return function SlashedIcon({ size = 24, ...props }: IconProps) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
                {paths}
                <path d="M3.5 20.5L20.5 3.5" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" />
            </svg>
        );
    };
}

export const MicrophoneOff = withSlash(
    <path
        d="M12 18.25C8.13401 18.25 5 15.116 5 11.25M12 18.25C15.866 18.25 19 15.116 19 11.25M12 18.25V21.25M10 21.25H14M12 15.25C9.79091 15.25 8.00006 13.4592 8.00006 11.25V6.74997C8.00006 4.54085 9.79091 2.75 12 2.75C14.2092 2.75 16 4.54085 16 6.74997V11.25C16 13.4592 14.2092 15.25 12 15.25Z"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
    />,
);

export const VideoOff = withSlash(
    <path
        d="M16.75 14.0781V16.5C16.75 17.3284 16.0784 18 15.25 18H4.25C3.42157 18 2.75 17.3284 2.75 16.5V7.5C2.75 6.67157 3.42157 6 4.25 6H15.25C16.0784 6 16.75 6.67157 16.75 7.5V9.92188M16.75 14.0781L20.4947 16.3016C20.828 16.4995 21.25 16.2593 21.25 15.8716V8.12838C21.25 7.74076 20.828 7.50056 20.4947 7.69845L16.75 9.92188M16.75 14.0781V9.92188"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
    />,
);

export const VolumeOff = withSlash(
    <path
        d="M9.50518 4.65867C10.9562 3.36887 13.25 4.39892 13.25 6.34034V17.6598C13.25 19.6012 10.9562 20.6313 9.50518 19.3415L6.30862 16.5001H4.25C3.00736 16.5001 2 15.4927 2 14.2501V9.75009C2 8.50745 3.00736 7.50009 4.25 7.50009H6.30858L9.50518 4.65867Z"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
    />,
);

export const PhoneOff = withSlash(
    <path
        d="M11 18.25H13M8 21.25H16C16.8284 21.25 17.5 20.5784 17.5 19.75V4.25C17.5 3.42157 16.8284 2.75 16 2.75H8C7.17157 2.75 6.5 3.42157 6.5 4.25V19.75C6.5 20.5784 7.17157 21.25 8 21.25Z"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
    />,
);

export const WifiOff = withSlash(
    <>
        <path
            d="M6 10.25C9.83969 7.25 14.1603 7.25 18 10.25M2.75 6.75C8.30169 2.4231 15.6983 2.4231 21.25 6.75M9.25 13.5C11.0397 12.0899 12.9603 12.0899 14.75 13.5"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <circle cx="12" cy="17.25" r="1.1" fill="currentColor" />
    </>,
);

export const ScreenShare: React.FC<IconProps> = ({ size = 24, ...props }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <rect x="3" y="4.75" width="18" height="12.5" rx="1.75" stroke="currentColor" strokeWidth={1.5} />
        <path d="M8.5 21.25H15.5M12 17.25V21.25" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
        <path d="M12 14.25V8.25M12 8.25L9.25 11M12 8.25L14.75 11" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export const ScreenShareOff = withSlash(
    <>
        <rect x="3" y="4.75" width="18" height="12.5" rx="1.75" stroke="currentColor" strokeWidth={1.5} />
        <path d="M8.5 21.25H15.5M12 17.25V21.25" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </>,
);

export const Presentation: React.FC<IconProps> = ({ size = 24, ...props }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path d="M2.75 4.75H21.25" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
        <path d="M3.75 4.75V15.25C3.75 16.0784 4.42157 16.75 5.25 16.75H18.75C19.5784 16.75 20.25 16.0784 20.25 15.25V4.75" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 16.75V21.25M8.5 21.25H15.5" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
        <path d="M8 13L11 9.5L13.5 11.75L16.5 8" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export const PictureInPictureOn: React.FC<IconProps> = ({ size = 24, ...props }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <rect x="2.75" y="4.75" width="18.5" height="14.5" rx="1.75" stroke="currentColor" strokeWidth={1.5} />
        <rect x="12.25" y="11.75" width="7" height="5" rx="1" fill="currentColor" />
    </svg>
);

export const LayoutGrid: React.FC<IconProps> = ({ size = 24, ...props }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path
            d="M12.0001 4V20M20 12L4 12M5.5 20H18.5C19.3284 20 20 19.3284 20 18.5V5.5C20 4.67157 19.3284 4 18.5 4H5.5C4.67157 4 4 4.67157 4 5.5V18.5C4 19.3284 4.67157 20 5.5 20Z"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

/** Recording indicator - deliberately not an icon (tailgrids has no record-dot glyph); a solid dot is the standard video-app convention. Uses `bg-current` so it inherits whatever color context (red/slate/etc) the caller's button/badge already sets, rather than assuming red. */
export const RecordDot: React.FC<{ size?: number; className?: string }> = ({ size = 10, className = "" }) => (
    <span className={`inline-block rounded-full bg-current ${className}`} style={{ width: size, height: size }} />
);

/** Loading spinner - tailgrids has no loader/spinner glyph; CSS spinner matches the pattern already used elsewhere in this codebase (`animate-spin rounded-full border-b-2`). */
export const Spinner: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = "" }) => (
    <div
        className={`animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
        style={{ width: size, height: size }}
    />
);
