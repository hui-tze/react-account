import type {SWRConfiguration, SWRResponse} from "swr";
import {authApiRequest, authFetcher, useConsoleSwr} from "@/lib/request-client/client";
import type {PaginationResponse} from "@/apis/pagination";

/*
 * The bell (laravel-account App\Domain\Services\Notifications). Notices are per user and per
 * company; the server only returns those whose module the user's role may view.
 */

export type NotificationSeverity = "info" | "warning" | "urgent";

export type AppNotification = {
    id: number,
    // e.g. einvoice_invalid, invoices_overdue: the screen's text is t(`notif_${type}_title`, data)
    type: string,
    module: string,
    severity: NotificationSeverity,
    // English fallback text
    title: string,
    body: string | null,
    data: Record<string, string | number | boolean | null>,
    link: {path?: string, doc?: {type: string, id: number}} | null,
    read: boolean,
    created_at: string,
};

export type NotificationSummary = {
    unread: number,
    urgent_unread: number,
    latest: AppNotification[],
    // unread notices in the user's other companies
    other_companies: {company_id: number, name: string, unread: number}[],
};

/** One kind of notice on "My notifications" (only the kinds the user's role can receive). */
export type NotificationTypePreference = {
    type: string,
    module: string,
    severity: NotificationSeverity,
    // English fallback text
    label: string,
    description: string,
    in_app: boolean,
    email: boolean,
};

export type EmailMode = "immediate" | "digest";

export type NotificationPreferences = {
    types: NotificationTypePreference[],
    // immediate: urgent ones by e-mail at once, the rest in the morning digest; digest: everything in the digest
    email_mode: EmailMode,
    email: string | null,
    // the company's mail server is set up and on
    email_ready: boolean,
};

export type MailEncryption = "ssl" | "starttls" | "none";

/** The company's outgoing mail server (the password is never sent back). */
export type MailSettings = {
    is_enabled: boolean,
    host: string | null,
    port: number,
    encryption: MailEncryption,
    username: string | null,
    has_password: boolean,
    from_address: string | null,
    from_name: string | null,
    reply_to: string | null,
    app_url: string | null,
    last_tested_at: string | null,
    last_test_ok: boolean | null,
    last_error: string | null,
    company_name: string | null,
};

export type MailSettingsRequest = Partial<Omit<MailSettings, "has_password" | "last_tested_at" | "last_test_ok" | "last_error" | "company_name">> & {
    // blank keeps the saved one
    password?: string | null,
    clear_password?: boolean,
};

export type NotificationThresholds = {
    bills_due_days: number,
    einvoice_late_days: number,
    grn_unbilled_days: number,
    unreconciled_days: number,
    budget_warn_percent: number,
    fiscal_year_warn_days: number,
};

/** How often the bell asks for new notices. */
export const NOTIFICATION_POLL_MS = 60_000;
export const NOTIFICATIONS_KEY = "/notifications";

export const notificationApi = {
    useSummary(config?: SWRConfiguration): SWRResponse<NotificationSummary> {
        return useConsoleSwr(`${NOTIFICATIONS_KEY}/summary`, authFetcher,
            {refreshInterval: NOTIFICATION_POLL_MS, revalidateOnFocus: true, ...config});
    },
    useList(params: URLSearchParams): SWRResponse<PaginationResponse<AppNotification>> {
        return useConsoleSwr(`${NOTIFICATIONS_KEY}?${params}`, authFetcher, {refreshInterval: NOTIFICATION_POLL_MS});
    },
    markRead: (id: number, read = true): Promise<void> => authApiRequest(`${NOTIFICATIONS_KEY}/${id}/read`).add({read}).post(),
    markAllRead: (): Promise<{updated: number}> => authApiRequest(`${NOTIFICATIONS_KEY}/read-all`).add({}).post(),

    usePreferences(): SWRResponse<NotificationPreferences> {
        return useConsoleSwr(`${NOTIFICATIONS_KEY}/preferences`, authFetcher, {revalidateOnFocus: false});
    },
    savePreferences: (data: {types: Pick<NotificationTypePreference, "type" | "in_app" | "email">[], email_mode: EmailMode}): Promise<NotificationPreferences> =>
        authApiRequest(`${NOTIFICATIONS_KEY}/preferences`).add(data).put(),
};

export const mailSettingApi = {
    useGet(): SWRResponse<MailSettings> {
        return useConsoleSwr("/mail-setting", authFetcher, {revalidateOnFocus: false});
    },
    save: (data: MailSettingsRequest): Promise<MailSettings> => authApiRequest("/mail-setting").add(data).put(),
    // tries the values on screen (saved or not) by sending a test e-mail to `to`
    test: (to: string, data: MailSettingsRequest): Promise<{ok: boolean, error: string | null, settings: MailSettings}> =>
        authApiRequest("/mail-setting/test").add({...data, to}).post(),
};
