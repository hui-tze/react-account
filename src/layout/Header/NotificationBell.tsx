import {useState} from "react";
import {Button, Dropdown} from "react-bootstrap";
import {Bell, CheckCircle, ChevronRight, Settings} from "react-feather";
import {Link} from "react-router-dom";
import SimpleBar from "simplebar-react";
import {useSmartTranslation} from "@/hooks/use-translation";
import {saveCompanyId} from "@/utils/token-utility";
import {notificationApi} from "@/apis/requests/notification-api";
import {NotificationItem, useOpenNotification} from "@/views/Notifications/notification-ui";

export const NOTIFICATIONS_PATH = "/notifications";

/**
 * The bell in the top bar: unread count (red when something urgent is waiting), the latest
 * notices, mark-all-read, and unread counts in the user's other companies. Refreshes every minute.
 */
export function NotificationBell() {
    const {t} = useSmartTranslation();
    const [show, setShow] = useState(false);
    const {data, mutate} = notificationApi.useSummary();
    const {open, markAll} = useOpenNotification();

    const unread = data?.unread ?? 0;
    const urgent = (data?.urgent_unread ?? 0) > 0;

    const goToCompany = (companyId: number) => {
        // this tab only; the user's default company stays as it is
        saveCompanyId(companyId);
        window.location.assign(NOTIFICATIONS_PATH);
    };

    return (
        <Dropdown className="dropdown-notifications notif-bell" show={show} align="end"
            onToggle={(next) => { setShow(next); if (next) { void mutate(); } }}>
            <Dropdown.Toggle variant="flush-dark" className="btn-icon btn-rounded flush-soft-hover no-caret"
                aria-label={unread ? t('notifBellUnread', {count: unread}) : t('notifications')}>
                <span className="icon">
                    <span className="position-relative">
                        <span className="feather-icon"><Bell /></span>
                        {unread > 0 && (
                            <span className={`notif-count${urgent ? " is-urgent" : ""}`}>{unread > 99 ? "99+" : unread}</span>
                        )}
                    </span>
                </span>
            </Dropdown.Toggle>

            <Dropdown.Menu className="p-0 notif-menu">
                <div className="notif-menu-head">
                    <div>
                        <div className="fw-semibold text-dark">{t('notifications')}</div>
                        <div className="small text-muted">{unread ? t('notifUnreadCount', {count: unread}) : t('notifAllCaughtUp')}</div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        {unread > 0 && (
                            <Button variant="link" size="sm" className="p-0 text-decoration-none" onClick={() => void markAll()}>
                                {t('notifMarkAllRead')}
                            </Button>
                        )}
                        <Link to={`${NOTIFICATIONS_PATH}/preferences`} className="notif-menu-gear" onClick={() => setShow(false)}
                            title={t('notifPrefsTitle')} aria-label={t('notifPrefsTitle')}>
                            <Settings size={15} />
                        </Link>
                    </div>
                </div>

                <SimpleBar className="notif-menu-body">
                    {!data ? <div className="loader-pendulums my-5" /> : data.latest.length === 0 ? (
                        <div className="notif-empty">
                            <CheckCircle size={28} />
                            <div className="fw-semibold mt-2">{t('notifEmptyTitle')}</div>
                            <div className="small text-muted">{t('notifEmptyText')}</div>
                        </div>
                    ) : data.latest.map(n => (
                        <NotificationItem key={n.id} notification={n} compact onOpen={(item) => { setShow(false); open(item); }} />
                    ))}
                </SimpleBar>

                {data && data.other_companies.length > 0 && (
                    <div className="notif-other-companies">
                        {data.other_companies.map(c => (
                            <button key={c.company_id} type="button" onClick={() => goToCompany(c.company_id)}>
                                <span>{t('notifOtherCompany', {count: c.unread, name: c.name})}</span>
                                <ChevronRight size={14} />
                            </button>
                        ))}
                    </div>
                )}

                <div className="dropdown-footer">
                    <Link to={NOTIFICATIONS_PATH} onClick={() => setShow(false)}>{t('notifViewAll')}</Link>
                </div>
            </Dropdown.Menu>
        </Dropdown>
    );
}
