import {useEffect, useMemo, useState} from "react";
import {Alert, Button, Form, Spinner} from "react-bootstrap";
import {ArrowLeft, Bell, Mail} from "react-feather";
import {Link} from "react-router-dom";
import SimpleBar from "simplebar-react";
import {Link as GuardedLink} from "@/components/Access/Guarded";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useAccess} from "@/providers/access";
import {type EmailMode, notificationApi, type NotificationTypePreference} from "@/apis/requests/notification-api";
import {EMAIL_NOTIFICATIONS_PATH} from "@/views/Settings/Organization/EmailNotifications";
import {NotificationTypeIcon} from "./notification-ui";

/** Object.fromEntries for the project's older TypeScript library setting. */
function fromPairs<V>(pairs: [string, V][]): Record<string, V> {
    return pairs.reduce<Record<string, V>>((all, [k, v]) => ({...all, [k]: v}), {});
}

export const NOTIFICATION_PREFERENCES_PATH = "/notifications/preferences";

type Choice = Pick<NotificationTypePreference, "in_app" | "email">;

/** My notifications: per kind of notice, show it in the bell and / or e-mail it; and when e-mails go out. */
export default function PreferencesPage() {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {canModule} = useAccess();
    const {data, error, mutate} = notificationApi.usePreferences();
    const [choices, setChoices] = useState<Record<string, Choice>>({});
    const [mode, setMode] = useState<EmailMode>("immediate");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (data) {
            setChoices(fromPairs(data.types.map(p => [p.type, {in_app: p.in_app, email: p.email}])));
            setMode(data.email_mode);
        }
    }, [data]);

    // kinds grouped by module, in the API's order
    const groups = useMemo(() => {
        const out: {module: string, types: NotificationTypePreference[]}[] = [];
        (data?.types ?? []).forEach(p => {
            const group = out.find(g => g.module === p.module);
            if (group) group.types.push(p); else out.push({module: p.module, types: [p]});
        });
        return out;
    }, [data]);

    const dirty = !!data && (mode !== data.email_mode || data.types.some(p => choices[p.type]?.in_app !== p.in_app || choices[p.type]?.email !== p.email));

    const setAll = (key: keyof Choice, value: boolean) => setChoices(prev => fromPairs(Object.entries(prev).map(([k, c]) => [k, {...c, [key]: value}])));

    const save = async () => {
        setSaving(true);
        try {
            const saved = await notificationApi.savePreferences({
                email_mode: mode,
                types: Object.entries(choices).map(([type, c]) => ({type, ...c})),
            });
            void mutate(saved, {revalidate: false});
            notify.success(t('notifPrefsSaved'));
        } catch (e) {
            notify.error(e);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="hk-pg-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-xxl py-4 notif-page notif-prefs">
                    <Link to="/notifications" className="small text-muted d-inline-flex align-items-center gap-1 mb-2 text-decoration-none">
                        <ArrowLeft size={14} />{t('notifications')}
                    </Link>
                    <div className="d-flex flex-wrap align-items-end gap-3 mb-4">
                        <div className="me-auto">
                            <h1 className="notif-page-title">{t('notifPrefsTitle')}</h1>
                            <p className="text-muted mb-0">{t('notifPrefsLead')}</p>
                        </div>
                    </div>

                    {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-5" /> : (
                        <>
                            {!data.email_ready && (
                                <Alert variant="light" className="np-alert">
                                    <Mail size={16} className="me-2 flex-shrink-0" />
                                    <span>
                                        {t('notifPrefsNoEmail')}{" "}
                                        {canModule("settings_organization") && <GuardedLink to={EMAIL_NOTIFICATIONS_PATH}>{t('notifPrefsSetUpEmail')}</GuardedLink>}
                                    </span>
                                </Alert>
                            )}

                            <section className="np-card mb-4">
                                <div className="np-card-title">{t('notifPrefsDelivery')}</div>
                                <div className="small text-muted mb-3">{t('notifPrefsSentTo', {email: data.email ?? "-"})}</div>
                                <Form.Check type="radio" id="np-mode-immediate" name="np-mode" checked={mode === "immediate"} onChange={() => setMode("immediate")}
                                    label={<><span className="fw-medium">{t('notifPrefsModeImmediate')}</span><div className="small text-muted">{t('notifPrefsModeImmediateHint')}</div></>} />
                                <Form.Check type="radio" id="np-mode-digest" name="np-mode" className="mt-2" checked={mode === "digest"} onChange={() => setMode("digest")}
                                    label={<><span className="fw-medium">{t('notifPrefsModeDigest')}</span><div className="small text-muted">{t('notifPrefsModeDigestHint')}</div></>} />
                            </section>

                            <section className="np-card p-0">
                                <div className="np-table-head">
                                    <span>{t('notifPrefsKind')}</span>
                                    <button type="button" onClick={() => setAll("in_app", !Object.values(choices).every(c => c.in_app))} title={t('notifPrefsToggleAll')}>
                                        <Bell size={14} />{t('notifPrefsInApp')}
                                    </button>
                                    <button type="button" onClick={() => setAll("email", !Object.values(choices).every(c => c.email))} title={t('notifPrefsToggleAll')}>
                                        <Mail size={14} />{t('notifPrefsEmail')}
                                    </button>
                                </div>
                                {groups.map(group => (
                                    <div key={group.module}>
                                        <div className="np-group">{t(`notifModule_${group.module}`, {defaultValue: group.module})}</div>
                                        {group.types.map(p => {
                                            const c = choices[p.type] ?? {in_app: p.in_app, email: p.email};
                                            return (
                                                <div key={p.type} className={`np-row notif-${p.severity}`}>
                                                    <div className="np-kind">
                                                        <NotificationTypeIcon type={p.type} module={p.module} />
                                                        <div className="min-w-0">
                                                            <div className="fw-medium text-dark">{t(`notifType_${p.type}`, {defaultValue: p.label})}</div>
                                                            <div className="small text-muted">{t(`notifTypeHint_${p.type}`, {defaultValue: p.description})}</div>
                                                        </div>
                                                    </div>
                                                    <Form.Check type="switch" id={`np-${p.type}-app`} className="np-switch" checked={c.in_app}
                                                        aria-label={`${p.label}: ${t('notifPrefsInApp')}`}
                                                        onChange={(e) => setChoices(prev => ({...prev, [p.type]: {...c, in_app: e.target.checked}}))} />
                                                    <Form.Check type="switch" id={`np-${p.type}-mail`} className="np-switch" checked={c.email}
                                                        aria-label={`${p.label}: ${t('notifPrefsEmail')}`}
                                                        onChange={(e) => setChoices(prev => ({...prev, [p.type]: {...c, email: e.target.checked}}))} />
                                                </div>
                                            );
                                        })}
                                    </div>
                                ))}
                            </section>

                            <div className="np-save-bar">
                                <span className="small text-muted">{dirty ? t('notifPrefsUnsaved') : ""}</span>
                                <Button onClick={() => void save()} disabled={!dirty || saving}>
                                    {saving && <Spinner size="sm" className="me-2" />}{t('saveChanges')}
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}
