import {useMemo} from "react";
import {Button, ButtonGroup, Card, Form} from "react-bootstrap";
import {CheckCircle, ChevronLeft, ChevronRight, Settings} from "react-feather";
import {Link, useSearchParams} from "react-router-dom";
import SimpleBar from "simplebar-react";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useAccess} from "@/providers/access";
import {notificationApi, type NotificationSeverity} from "@/apis/requests/notification-api";
import {NOTIFICATION_MODULES, NotificationItem, useOpenNotification} from "./notification-ui";

const SEVERITIES: NotificationSeverity[] = ["urgent", "warning", "info"];

/** All the user's notices in this company: All / Unread, by module and severity, newest first. */
export default function NotificationsPage() {
    const {t} = useSmartTranslation();
    const {canModule} = useAccess();
    const [search, setSearch] = useSearchParams();
    const {open, setRead, markAll} = useOpenNotification();

    const unreadOnly = search.get("unread") === "1";
    const module = search.get("module") ?? "";
    const severity = search.get("severity") ?? "";
    const page = Math.max(1, Number(search.get("page") ?? 1));

    const params = useMemo(() => {
        const q = new URLSearchParams({page: String(page)});
        if (unreadOnly) q.set("unread_only", "1");
        if (module) q.set("module", module);
        if (severity) q.set("severity", severity);
        return q;
    }, [page, unreadOnly, module, severity]);

    const {data, error, isLoading} = notificationApi.useList(params);
    const {data: summary} = notificationApi.useSummary();

    const set = (key: string, value: string | null) => setSearch(prev => {
        if (value) prev.set(key, value); else prev.delete(key);
        if (key !== "page") prev.delete("page");
        return prev;
    }, {replace: true});

    const modules = NOTIFICATION_MODULES.filter(m => canModule(m));
    const meta = data?.meta;

    return (
        <div className="hk-pg-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-xxl py-4 notif-page">
                    <div className="d-flex flex-wrap align-items-end gap-3 mb-4">
                        <div className="me-auto">
                            <h1 className="notif-page-title">{t('notifications')}</h1>
                            <p className="text-muted mb-0">{t('notifPageLead')}</p>
                        </div>
                        {(summary?.unread ?? 0) > 0 && (
                            <Button variant="outline-primary" size="sm" onClick={() => void markAll()}>
                                <CheckCircle size={14} className="me-1" />{t('notifMarkAllRead')}
                            </Button>
                        )}
                        <Link to="/notifications/preferences" className="btn btn-sm btn-outline-secondary">
                            <Settings size={14} className="me-1" />{t('notifPrefsTitle')}
                        </Link>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <ButtonGroup size="sm">
                            <Button variant={unreadOnly ? "outline-secondary" : "secondary"} onClick={() => set("unread", null)}>{t('all')}</Button>
                            <Button variant={unreadOnly ? "secondary" : "outline-secondary"} onClick={() => set("unread", "1")}>
                                {t('notifUnread')}{summary?.unread ? ` (${summary.unread})` : ""}
                            </Button>
                        </ButtonGroup>
                        <Form.Select size="sm" value={module} onChange={(e) => set("module", e.target.value || null)} style={{width: 200}} aria-label={t('module')}>
                            <option value="">{t('notifAllModules')}</option>
                            {modules.map(m => <option key={m} value={m}>{t(`notifModule_${m}`)}</option>)}
                        </Form.Select>
                        <Form.Select size="sm" value={severity} onChange={(e) => set("severity", e.target.value || null)} style={{width: 170}} aria-label={t('notifSeverity')}>
                            <option value="">{t('notifAllSeverities')}</option>
                            {SEVERITIES.map(s => <option key={s} value={s}>{t(`notifSeverity_${s}`)}</option>)}
                        </Form.Select>
                    </div>

                    <Card className="card-border notif-list">
                        {error ? <Card.Body><ConditionalError error={error} /></Card.Body> : isLoading || !data ? <div className="loader-pendulums my-5" /> : data.data.length === 0 ? (
                            <div className="notif-empty py-5">
                                <CheckCircle size={32} />
                                <div className="fw-semibold mt-2">{unreadOnly || module || severity ? t('notifNoMatch') : t('notifEmptyTitle')}</div>
                                <div className="small text-muted">{t('notifEmptyText')}</div>
                            </div>
                        ) : data.data.map(n => (
                            <NotificationItem key={n.id} notification={n} onOpen={open} onToggleRead={(item) => void setRead(item, !item.read)} />
                        ))}
                    </Card>

                    {meta && meta.last_page > 1 && (
                        <div className="d-flex align-items-center justify-content-between mt-3 small text-muted">
                            <span>{t('notifShowing', {from: meta.from, to: meta.to, total: meta.total})}</span>
                            <ButtonGroup size="sm">
                                <Button variant="outline-secondary" disabled={page <= 1} onClick={() => set("page", String(page - 1))} aria-label={t('previous')}><ChevronLeft size={14} /></Button>
                                <Button variant="outline-secondary" disabled={page >= meta.last_page} onClick={() => set("page", String(page + 1))} aria-label={t('next')}><ChevronRight size={14} /></Button>
                            </ButtonGroup>
                        </div>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}
