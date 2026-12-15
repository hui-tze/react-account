import {FormEvent, ReactNode, useEffect, useState} from "react";
import {Alert, Badge, Button, Col, Form, InputGroup, Row, Spinner} from "react-bootstrap";
import {AlertTriangle, CheckCircle, Eye, EyeOff, Lock, Mail, Send, Sliders} from "react-feather";
import SimpleBar from "simplebar-react";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {PageHeader} from "@/layout/Module/PageHeader";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {RequestError} from "@/lib/request-util/exception";
import {useAccess} from "@/providers/access";
import {formatDateTime} from "@/utils/display-format";
import {loadAccountUser} from "@/utils/token-utility";
import {useGetSystemSettings, saveSystemSettings} from "@/apis/requests/system-setting-api";
import {type MailEncryption, type MailSettings, mailSettingApi, type MailSettingsRequest, type NotificationThresholds} from "@/apis/requests/notification-api";

export const EMAIL_NOTIFICATIONS_PATH = "/settings/organization/email-notifications";

/** Object.fromEntries for the project's older TypeScript library setting. */
function fromPairs<V>(pairs: [string, V][]): Record<string, V> {
    return pairs.reduce<Record<string, V>>((all, [k, v]) => ({...all, [k]: v}), {});
}

type FieldErrors = Record<string, string>;

/** Laravel's per-field messages from a failed request. */
function fieldErrors(e: unknown): FieldErrors {
    const errors = e instanceof RequestError ? (e.requestException as unknown as {errors?: Record<string, string[]>}).errors : undefined;
    return fromPairs(Object.entries(errors ?? {}).map(([k, v]): [string, string] => [k, v[0]]));
}

// common providers: fill the server fields in one click
const PRESETS: {key: string, label: string, host: string, port: number, encryption: MailEncryption}[] = [
    {key: "gmail", label: "Gmail / Google Workspace", host: "smtp.gmail.com", port: 587, encryption: "starttls"},
    {key: "m365", label: "Microsoft 365 / Outlook", host: "smtp.office365.com", port: 587, encryption: "starttls"},
    {key: "zoho", label: "Zoho Mail", host: "smtp.zoho.com", port: 465, encryption: "ssl"},
];

const ENCRYPTION_PORTS: Record<MailEncryption, number> = {ssl: 465, starttls: 587, none: 25};

/**
 * Settings → Organization → Email & Notifications: the company's outgoing mail server (used for
 * notification e-mails), a test send, and the day counts / percentages the morning alerts use.
 */
export default function EmailNotificationsSettings() {
    const {t} = useSmartTranslation();
    const {data, error, mutate} = mailSettingApi.useGet();

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid py-3 email-settings">
                    <PageHeader description={t('emailSettingsLead')} />
                    {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-5" /> : (
                        <Row className="g-4">
                            <Col xl={7}><MailServerCard settings={data} onSaved={(s) => void mutate(s, {revalidate: false})} /></Col>
                            <Col xl={5}><ThresholdsCard /></Col>
                        </Row>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}

function Card({icon, title, subtitle, badge, children}: {icon: ReactNode, title: string, subtitle: string, badge?: ReactNode, children: ReactNode}) {
    return (
        <section className="es-card">
            <header className="es-card-head">
                <span className="es-card-icon">{icon}</span>
                <div className="flex-grow-1 min-w-0">
                    <h5 className="es-card-title">{title}</h5>
                    <p className="es-card-sub">{subtitle}</p>
                </div>
                {badge}
            </header>
            <div className="es-card-body">{children}</div>
        </section>
    );
}

function MailStatusBadge({settings}: {settings: MailSettings}) {
    const {t} = useSmartTranslation();
    if (!settings.is_enabled) {
        return <Badge bg="light" className="badge-soft-secondary">{t('emailStatusOff')}</Badge>;
    }
    if (settings.last_test_ok === false) {
        return <Badge bg="light" className="badge-soft-danger"><AlertTriangle size={12} className="me-1" />{t('emailStatusProblem')}</Badge>;
    }
    return <Badge bg="light" className="badge-soft-success"><CheckCircle size={12} className="me-1" />{t('emailStatusOn')}</Badge>;
}

type MailForm = {
    is_enabled: boolean, host: string, port: string, encryption: MailEncryption, username: string, password: string,
    from_address: string, from_name: string, reply_to: string, app_url: string,
};

const toForm = (s: MailSettings): MailForm => ({
    is_enabled: s.is_enabled, host: s.host ?? "", port: String(s.port || 587), encryption: s.encryption, username: s.username ?? "", password: "",
    from_address: s.from_address ?? "", from_name: s.from_name ?? "", reply_to: s.reply_to ?? "",
    // a sensible guess for the links in e-mails: where this screen is open
    app_url: s.app_url ?? window.location.origin,
});

const toRequest = (f: MailForm): MailSettingsRequest => ({
    is_enabled: f.is_enabled, host: f.host.trim() || null, port: Number(f.port) || 587, encryption: f.encryption,
    username: f.username.trim() || null, password: f.password || null,
    from_address: f.from_address.trim() || null, from_name: f.from_name.trim() || null, reply_to: f.reply_to.trim() || null,
    app_url: f.app_url.trim() || null,
});

function MailServerCard({settings, onSaved}: {settings: MailSettings, onSaved: (s: MailSettings) => void}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {canHere} = useAccess();
    const canEdit = canHere("edit");

    const [form, setForm] = useState<MailForm>(() => toForm(settings));
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [testTo, setTestTo] = useState(loadAccountUser()?.email ?? "");
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState<{ok: boolean, error: string | null} | null>(null);

    useEffect(() => setForm(toForm(settings)), [settings]);

    const set = <K extends keyof MailForm>(key: K, value: MailForm[K]) => {
        setForm(prev => ({...prev, [key]: value}));
        setErrors(prev => ({...prev, [key]: ""}));
    };

    const usePreset = (preset: typeof PRESETS[number]) => setForm(prev => ({...prev, host: preset.host, port: String(preset.port), encryption: preset.encryption}));

    const save = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const saved = await mailSettingApi.save(toRequest(form));
            onSaved(saved);
            notify.success(t('emailSettingsSaved'));
        } catch (err) {
            setErrors(fieldErrors(err));
            notify.error(err);
        } finally {
            setSaving(false);
        }
    };

    const test = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const result = await mailSettingApi.test(testTo, toRequest(form));
            setTestResult({ok: result.ok, error: result.error});
            onSaved(result.settings);
        } catch (err) {
            setErrors(fieldErrors(err));
            setTestResult({ok: false, error: err instanceof Error ? err.message : String(err)});
        } finally {
            setTesting(false);
        }
    };

    const field = (key: keyof MailForm, label: string, input: ReactNode, hint?: string) => (
        <Form.Group className="mb-3" controlId={`mail-${key}`}>
            <Form.Label className="small fw-medium">{label}</Form.Label>
            {input}
            {errors[key] ? <div className="invalid-feedback d-block">{errors[key]}</div> : hint && <Form.Text muted>{hint}</Form.Text>}
        </Form.Group>
    );
    const text = (key: keyof MailForm, props: Record<string, unknown> = {}) => (
        <Form.Control value={form[key] as string} isInvalid={!!errors[key]} onChange={(e) => set(key, e.target.value as never)} {...props} />
    );

    return (
        <Card icon={<Mail size={20} />} title={t('emailServerTitle')} subtitle={t('emailServerSub')} badge={<MailStatusBadge settings={settings} />}>
            <Form onSubmit={save} noValidate>
                {!canEdit && <div className="access-view-only mb-3"><Lock size={14} />{t('viewOnlyCannotEdit')}</div>}
                <fieldset disabled={!canEdit}>
                    <div className="es-enable">
                        <Form.Check type="switch" id="mail-enabled" checked={form.is_enabled} onChange={(e) => set("is_enabled", e.target.checked)}
                            label={<span className="fw-semibold">{t('emailEnable')}</span>} />
                        <div className="small text-muted">{t('emailEnableHint')}</div>
                    </div>

                    <div className="es-section-label">{t('emailServerSection')}</div>
                    <div className="d-flex flex-wrap gap-2 mb-3">
                        <span className="small text-muted align-self-center">{t('emailPresets')}</span>
                        {PRESETS.map(p => (
                            <Button key={p.key} size="sm" variant={form.host === p.host ? "primary" : "outline-secondary"} onClick={() => usePreset(p)}>{p.label}</Button>
                        ))}
                    </div>
                    <Row>
                        <Col md={6}>{field("host", t('emailHost'), text("host", {placeholder: "smtp.example.com", autoComplete: "off"}))}</Col>
                        <Col xs={6} md={3}>{field("encryption", t('emailEncryption'), (
                            <Form.Select value={form.encryption} onChange={(e) => {
                                const value = e.target.value as MailEncryption;
                                setForm(prev => ({...prev, encryption: value, port: String(ENCRYPTION_PORTS[value])}));
                            }}>
                                <option value="starttls">STARTTLS</option>
                                <option value="ssl">SSL/TLS</option>
                                <option value="none">{t('emailEncryptionNone')}</option>
                            </Form.Select>
                        ))}</Col>
                        <Col xs={6} md={3}>{field("port", t('emailPort'), text("port", {type: "number", min: 1, max: 65535}))}</Col>
                        <Col md={6}>{field("username", t('emailUsername'), text("username", {autoComplete: "off", placeholder: t('emailUsernamePlaceholder')}))}</Col>
                        <Col md={6}>{field("password", t('emailPassword'), (
                            <InputGroup>
                                <Form.Control type={showPassword ? "text" : "password"} value={form.password} autoComplete="new-password" isInvalid={!!errors.password}
                                    placeholder={settings.has_password ? t('emailPasswordKeep') : ""} onChange={(e) => set("password", e.target.value)} />
                                <Button variant="outline-secondary" onClick={() => setShowPassword(v => !v)} aria-label={t('emailShowPassword')}>
                                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                </Button>
                            </InputGroup>
                        ), t('emailPasswordHint'))}</Col>
                    </Row>

                    <div className="es-section-label">{t('emailSenderSection')}</div>
                    <Row>
                        <Col md={6}>{field("from_address", t('emailFromAddress'), text("from_address", {type: "email", placeholder: "accounts@yourcompany.com"}))}</Col>
                        <Col md={6}>{field("from_name", t('emailFromName'), text("from_name", {placeholder: settings.company_name ?? ""}))}</Col>
                        <Col md={6}>{field("reply_to", t('emailReplyTo'), text("reply_to", {type: "email"}), t('emailReplyToHint'))}</Col>
                        <Col md={6}>{field("app_url", t('emailAppUrl'), text("app_url", {type: "url", placeholder: "https://"}), t('emailAppUrlHint'))}</Col>
                    </Row>
                </fieldset>

                <div className="es-test">
                    <div className="fw-semibold mb-1"><Send size={14} className="me-1" />{t('emailTestTitle')}</div>
                    <div className="small text-muted mb-2">{t('emailTestHint')}</div>
                    <div className="d-flex flex-wrap gap-2">
                        <Form.Control type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} style={{maxWidth: 300}} aria-label={t('emailTestTo')} placeholder={t('emailTestTo')} />
                        <Button variant="outline-primary" onClick={() => void test()} disabled={testing || !testTo || !canEdit}>
                            {testing && <Spinner size="sm" className="me-2" />}{t('emailSendTest')}
                        </Button>
                    </div>
                    {testResult && (
                        <Alert variant={testResult.ok ? "success" : "danger"} className="mt-3 mb-0 small">
                            {testResult.ok ? t('emailTestOk', {to: testTo}) : <><strong>{t('emailTestFailed')}</strong> {testResult.error}</>}
                        </Alert>
                    )}
                    {!testResult && settings.last_tested_at && (
                        <div className={`small mt-2 ${settings.last_test_ok ? "text-muted" : "text-danger"}`}>
                            {settings.last_test_ok
                                ? t('emailLastTestOk', {at: formatDateTime(settings.last_tested_at)})
                                : <>{t('emailLastProblem')} {settings.last_error}</>}
                        </div>
                    )}
                </div>

                {canEdit && (
                    <div className="d-flex justify-content-end mt-3">
                        <Button type="submit" disabled={saving}>{saving && <Spinner size="sm" className="me-2" />}{t('saveChanges')}</Button>
                    </div>
                )}
            </Form>
        </Card>
    );
}

const THRESHOLDS: {key: keyof NotificationThresholds, unit: "days" | "percent", min: number, max: number}[] = [
    {key: "bills_due_days", unit: "days", min: 1, max: 60},
    {key: "einvoice_late_days", unit: "days", min: 1, max: 60},
    {key: "grn_unbilled_days", unit: "days", min: 1, max: 365},
    {key: "unreconciled_days", unit: "days", min: 1, max: 365},
    {key: "budget_warn_percent", unit: "percent", min: 10, max: 99},
    {key: "fiscal_year_warn_days", unit: "days", min: 1, max: 180},
];

function ThresholdsCard() {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {canHere} = useAccess();
    const canEdit = canHere("edit");
    const {data, error, mutate} = useGetSystemSettings("notifications", {revalidateOnFocus: false});
    const [values, setValues] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (data) {
            setValues(fromPairs(THRESHOLDS.map((th): [string, string] => [th.key, String(data[th.key] ?? "")])));
        }
    }, [data]);

    const invalid = (key: string) => {
        const th = THRESHOLDS.find(x => x.key === key)!;
        const n = Number(values[key]);
        return !Number.isInteger(n) || n < th.min || n > th.max;
    };

    const save = async (e: FormEvent) => {
        e.preventDefault();
        if (THRESHOLDS.some(th => invalid(th.key))) {
            return;
        }
        setSaving(true);
        try {
            const saved = await saveSystemSettings("notifications", fromPairs(THRESHOLDS.map((th): [string, number] => [th.key, Number(values[th.key])])) as Partial<NotificationThresholds>);
            void mutate(saved, {revalidate: false});
            notify.success(t('emailSettingsSaved'));
        } catch (err) {
            notify.error(err);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card icon={<Sliders size={20} />} title={t('notifThresholdsTitle')} subtitle={t('notifThresholdsSub')}>
            {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-4" /> : (
                <Form onSubmit={save} noValidate>
                    <fieldset disabled={!canEdit}>
                        {THRESHOLDS.map(th => (
                            <Form.Group key={th.key} className="es-threshold" controlId={`th-${th.key}`}>
                                <div className="flex-grow-1 min-w-0">
                                    <Form.Label className="fw-medium mb-0">{t(`notifThreshold_${th.key}`)}</Form.Label>
                                    <div className="small text-muted">{t(`notifThresholdHint_${th.key}`)}</div>
                                </div>
                                <InputGroup size="sm" className="es-threshold-input">
                                    <Form.Control type="number" min={th.min} max={th.max} value={values[th.key] ?? ""} isInvalid={invalid(th.key)}
                                        onChange={(e) => setValues(prev => ({...prev, [th.key]: e.target.value}))} />
                                    <InputGroup.Text>{th.unit === "percent" ? "%" : t('days')}</InputGroup.Text>
                                </InputGroup>
                            </Form.Group>
                        ))}
                    </fieldset>
                    {canEdit && (
                        <div className="d-flex justify-content-end mt-3">
                            <Button type="submit" disabled={saving || THRESHOLDS.some(th => invalid(th.key))}>{saving && <Spinner size="sm" className="me-2" />}{t('saveChanges')}</Button>
                        </div>
                    )}
                </Form>
            )}
        </Card>
    );
}
