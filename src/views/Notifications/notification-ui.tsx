import {MouseEvent} from "react";
import {type Icon as FeatherIcon, AlertOctagon, Archive, AlertTriangle, Bell, BookOpen, Briefcase, Calendar, Clock, CreditCard, FileText, Inbox, Key, Layers, Package, PieChart, Truck, UserCheck, XOctagon} from "react-feather";
import {useNavigate} from "react-router-dom";
import {useSWRConfig} from "swr";
import {ApiEndpoint} from "@/config";
import {useSmartTranslation} from "@/hooks/use-translation";
import {getCurrentLanguage} from "@/i18n/language";
import {formatAmount, formatDate, formatDateTime} from "@/utils/display-format";
import {type AppNotification, notificationApi, NOTIFICATIONS_KEY} from "@/apis/requests/notification-api";

/** Icon of each notice type (bell for anything new). */
const ICONS: Record<string, FeatherIcon> = {
    einvoice_invalid: XOctagon,
    einvoice_failed: AlertOctagon,
    einvoice_rejection_requested: AlertTriangle,
    einvoice_not_submitted: Inbox,
    einvoice_consolidation_due: Layers,
    einvoice_certificate: Key,
    invoices_overdue: Clock,
    credit_limit_exceeded: CreditCard,
    bills_due: Calendar,
    grn_unbilled: Truck,
    bank_not_reconciled: Briefcase,
    stock_low: Package,
    budget_threshold: PieChart,
    fiscal_year: BookOpen,
    access_changed: UserCheck,
    depreciation_due: Archive,
};

/** Modules notices come from, in the order the filters list them ("account" = about you). */
export const NOTIFICATION_MODULES = ["einvoice", "sales_invoices", "supplier_bills", "goods_receipts", "banking", "inventory", "budgets", "fixed_assets", "settings_gl", "account"] as const;

/** A notice kind's icon in its severity colours (the parent sets notif-<severity>). */
export function NotificationTypeIcon({type, module, size = 18}: {type: string, module: string, size?: number}) {
    const Icon = ICONS[type] ?? (module === "einvoice" ? FileText : Bell);
    return <span className="notif-icon"><Icon size={size} /></span>;
}

// data keys shown as money / dates in the text
const MONEY_KEYS = ["amount", "total_amount"];
const MONEY_KEYS_EXTRA = ["owed", "limit", "actual", "budget_amount"];
const DATE_KEYS = ["due_by", "first_due", "oldest", "expiry", "end"];

/** A notice's title and text in the user's language, from its type and data (the stored English text when untranslated). */
export function useNotificationText() {
    const {t} = useSmartTranslation();
    return (n: AppNotification) => {
        const params: Record<string, unknown> = {};
        Object.entries(n.data ?? {}).forEach(([key, value]) => {
            params[key] = value === null ? "" : [...MONEY_KEYS, ...MONEY_KEYS_EXTRA].includes(key) ? formatAmount(value as number)
                : DATE_KEYS.includes(key) ? formatDate(String(value)) : key === "deadline" ? formatDateTime(String(value).replace(" ", "T")) : value;
        });
        return {
            title: t(`notif_${n.type}_title`, {...params, defaultValue: n.title}),
            body: n.body || n.data?.error ? t(`notif_${n.type}_body`, {...params, defaultValue: n.body ?? ""}) : "",
        };
    };
}

/** "5 minutes ago", "yesterday"… in the user's language; the date past a week. */
export function timeAgo(iso: string): string {
    const then = new Date(iso);
    const seconds = Math.round((then.getTime() - Date.now()) / 1000);
    const abs = Math.abs(seconds);
    // typed loosely: the project's TypeScript library setting predates RelativeTimeFormat
    const rtf = new (Intl as unknown as {RelativeTimeFormat: new (lang: string, opts: object) => {format: (n: number, unit: string) => string}})
        .RelativeTimeFormat(getCurrentLanguage() || "en", {numeric: "auto"});
    if (abs < 60) {
        return rtf.format(0, "second");
    }
    if (abs < 3600) {
        return rtf.format(Math.round(seconds / 60), "minute");
    }
    if (abs < 86400) {
        return rtf.format(Math.round(seconds / 3600), "hour");
    }
    if (abs < 7 * 86400) {
        return rtf.format(Math.round(seconds / 86400), "day");
    }
    return formatDateTime(iso);
}

/** Opens a notice (marking it read) and refreshes the bell and lists. */
export function useOpenNotification() {
    const navigate = useNavigate();
    const {mutate} = useSWRConfig();
    const refresh = () => mutate((key) => typeof key === "string" && key.startsWith(`${ApiEndpoint}${NOTIFICATIONS_KEY}`));

    const setRead = async (n: AppNotification, read: boolean) => {
        await notificationApi.markRead(n.id, read).catch(() => undefined);
        void refresh();
    };

    const open = (n: AppNotification) => {
        if (!n.read) {
            void setRead(n, true);
        }
        if (n.link?.path) {
            navigate(n.link.path);
        }
    };

    const markAll = async () => {
        await notificationApi.markAllRead().catch(() => undefined);
        void refresh();
    };

    return {open, setRead, markAll, refresh};
}

type ItemProps = {
    notification: AppNotification,
    onOpen: (n: AppNotification) => void,
    onToggleRead?: (n: AppNotification) => void,
    compact?: boolean,
};

/** One notice: severity-coloured icon, title, text, module and time; unread ones are marked. */
export function NotificationItem({notification: n, onOpen, onToggleRead, compact}: ItemProps) {
    const {t} = useSmartTranslation();
    const text = useNotificationText()(n);

    const toggle = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onToggleRead?.(n);
    };

    return (
        <div role="button" tabIndex={0} className={`notif-item notif-${n.severity}${n.read ? "" : " is-unread"}${compact ? " is-compact" : ""}`}
            onClick={() => onOpen(n)} onKeyDown={(e) => { if (e.key === "Enter") onOpen(n); }}>
            <NotificationTypeIcon type={n.type} module={n.module} size={compact ? 16 : 18} />
            <span className="notif-main">
                <span className="notif-title">{text.title}</span>
                {text.body && <span className="notif-body">{text.body}</span>}
                <span className="notif-meta">
                    <span className="notif-module">{t(`notifModule_${n.module}`, {defaultValue: n.module})}</span>
                    <span>·</span>
                    <time dateTime={n.created_at} title={formatDateTime(n.created_at)}>{timeAgo(n.created_at)}</time>
                </span>
            </span>
            {onToggleRead ? (
                <button type="button" className="notif-read-toggle" onClick={toggle}
                    title={n.read ? t('notifMarkUnread') : t('notifMarkRead')} aria-label={n.read ? t('notifMarkUnread') : t('notifMarkRead')}>
                    <span className="notif-dot" />
                </button>
            ) : !n.read && <span className="notif-dot" aria-label={t('notifUnread')} />}
        </div>
    );
}
