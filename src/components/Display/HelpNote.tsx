import {ReactNode} from "react";
import {Info} from "react-feather";

/**
 * Guidance that needs more than the one-line page description (how a screen works, rules that
 * apply). One look everywhere: light panel, info icon, small text. Keep it short.
 */
export function HelpNote({title, children, className}: {title?: ReactNode, children: ReactNode, className?: string}) {
    return (
        <div className={`help-note ${className ?? ""}`}>
            <Info size={16} className="help-note-icon" />
            <div className="help-note-body">
                {title && <div className="help-note-title">{title}</div>}
                {children}
            </div>
        </div>
    );
}
