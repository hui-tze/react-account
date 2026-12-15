import {Fragment, useState} from "react";
import {Badge, Button, ButtonGroup, Col, Form, Row, Table} from "react-bootstrap";
import {ChevronDown, ChevronLeft, ChevronRight, ChevronUp} from "react-feather";
import {PageHeader} from "@/layout/Module/PageHeader";
import SimpleBar from "simplebar-react";
import type {SWRResponse} from "swr";
import {authFetcher, useConsoleSwr} from "@/lib/request-client/client";
import type {PaginationResponse} from "@/apis/pagination";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDateTime} from "@/utils/display-format";
import {SearchBox} from "@/views/Sales/shared/SearchBox";

export type AuditEntry = {
    id: number,
    created_at: string,
    user_id: number | null,
    user_name: string | null,
    user_email: string | null,
    action: string,
    module: string | null,
    resource: string | null,
    record_type: string | null,
    record_label: string | null,
    record_id: number | null,
    reference: string | null,
    changes: Record<string, [unknown, unknown]> | null,
    payload: unknown,
    method: string | null,
    path: string | null,
    ip_address: string | null,
    user_agent: string | null,
};

type AuditFilters = {users: {id: number, name: string, email: string}[], actions: string[], modules: string[]};

const auditApi = {
    useList: (params: URLSearchParams): SWRResponse<PaginationResponse<AuditEntry>> => useConsoleSwr(`/audit-log?${params}`, authFetcher),
    useFilters: (): SWRResponse<AuditFilters> => useConsoleSwr("/audit-log/filters", authFetcher, {revalidateOnFocus: false}),
};

const ACTION_TINTS: Record<string, string> = {
    created: "badge-soft-success",
    updated: "badge-soft-primary",
    deleted: "badge-soft-danger",
    voided: "badge-soft-danger",
    cancelled: "badge-soft-danger",
    signed_in: "badge-soft-secondary",
    sign_in_failed: "badge-soft-warning",
    locked: "badge-soft-secondary",
    unlocked: "badge-soft-secondary",
    unlock_failed: "badge-soft-warning",
    signed_out: "badge-soft-secondary",
};

/** "account_code" → "Account code". */
const humanize = (key: string) => key.replace(/_id$/, "").replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
const show = (value: unknown) => value === null || value === undefined || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);

/**
 * The change history: every create, edit, void and delete made through the app, and every
 * sign-in, with who did it, when, from where, and what changed. Read-only.
 */
export default function AuditTrailPage() {
    const {t} = useSmartTranslation();
    const [filters, setFilters] = useState({q: "", user_id: "", action: "", module: "", date_from: "", date_to: ""});
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<number | null>(null);
    const set = (key: keyof typeof filters) => (value: string) => {
        setFilters(f => ({...f, [key]: value}));
        setPage(1);
    };

    const params = new URLSearchParams({page: String(page)});
    Object.entries(filters).forEach(([k, v]) => v && params.set(k, v));
    const {data, error} = auditApi.useList(params);
    const {data: choices} = auditApi.useFilters();
    const meta = data?.meta;

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid py-3 audit-trail">
                    <PageHeader description={t('auditLead')} />
                    <Row className="filter-bar">
                        <Col md={3}><SearchBox value={filters.q} onChange={set("q")} placeholder={t('auditSearch')} /></Col>
                        <Col md="auto">
                            <Form.Select value={filters.user_id} onChange={(e) => set("user_id")(e.target.value)} aria-label={t('auditUser')}>
                                <option value="">{t('auditAllUsers')}</option>
                                {(choices?.users ?? []).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </Form.Select>
                        </Col>
                        <Col md="auto">
                            <Form.Select value={filters.action} onChange={(e) => set("action")(e.target.value)} aria-label={t('auditAction')}>
                                <option value="">{t('auditAllActions')}</option>
                                {(choices?.actions ?? []).map(a => <option key={a} value={a}>{t(`auditAction_${a}`, {defaultValue: humanize(a)})}</option>)}
                            </Form.Select>
                        </Col>
                        <Col md="auto">
                            <Form.Select value={filters.module} onChange={(e) => set("module")(e.target.value)} aria-label={t('module')}>
                                <option value="">{t('notifAllModules')}</option>
                                {(choices?.modules ?? []).map(m => <option key={m} value={m}>{t(`accessModule_${m}`, {defaultValue: humanize(m)})}</option>)}
                            </Form.Select>
                        </Col>
                        <Col md="auto" className="d-flex align-items-center gap-2">
                            <Form.Control type="date" value={filters.date_from} onChange={(e) => set("date_from")(e.target.value)} aria-label={t('dateFrom')} />
                            <span className="text-muted">–</span>
                            <Form.Control type="date" value={filters.date_to} onChange={(e) => set("date_to")(e.target.value)} aria-label={t('dateTo')} />
                        </Col>
                    </Row>

                    {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-5" /> : (
                        <div className="card card-border">
                            <div className="table-responsive">
                                <Table hover className="mb-0 audit-table">
                                    <thead>
                                        <tr><th style={{width: 160}}>{t('auditWhen')}</th><th>{t('auditUser')}</th><th>{t('auditAction')}</th>
                                            <th>{t('auditWhat')}</th><th>{t('auditFrom')}</th><th style={{width: 40}} /></tr>
                                    </thead>
                                    <tbody>
                                        {data.data.map(e => {
                                            const changeCount = e.changes ? Object.keys(e.changes).length : 0;
                                            const isOpen = open === e.id;
                                            return (
                                                <Fragment key={e.id}>
                                                    <tr onClick={() => setOpen(isOpen ? null : e.id)} style={{cursor: "pointer"}} className={isOpen ? "table-active" : undefined}>
                                                        <td className="text-nowrap small">{formatDateTime(e.created_at)}</td>
                                                        <td>{e.user_name ?? <span className="text-muted">—</span>}{e.user_email && <div className="small text-muted">{e.user_email}</div>}</td>
                                                        <td><Badge bg="light" className={ACTION_TINTS[e.action] ?? "badge-soft-info"}>{t(`auditAction_${e.action}`, {defaultValue: humanize(e.action)})}</Badge></td>
                                                        <td>
                                                            <span className="fw-semibold">{e.record_label}</span>{e.reference && <span> {e.reference}</span>}
                                                            {changeCount > 0 && <div className="small text-muted">{t('auditFieldsChanged', {count: changeCount})}</div>}
                                                        </td>
                                                        <td className="small text-muted text-nowrap">{e.ip_address}</td>
                                                        <td>{isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</td>
                                                    </tr>
                                                    {isOpen && (
                                                        <tr className="audit-detail">
                                                            <td colSpan={6}>
                                                                {e.changes && (
                                                                    <Table size="sm" bordered className="mb-3 bg-white">
                                                                        <thead><tr><th>{t('auditField')}</th><th>{t('auditBefore')}</th><th>{t('auditAfter')}</th></tr></thead>
                                                                        <tbody>
                                                                            {Object.entries(e.changes).map(([field, [before, after]]) => (
                                                                                <tr key={field}><td className="fw-medium">{humanize(field)}</td>
                                                                                    <td className="text-danger">{show(before)}</td><td className="text-success">{show(after)}</td></tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </Table>
                                                                )}
                                                                {e.payload !== null && e.payload !== undefined && (
                                                                    <details>
                                                                        <summary className="small fw-semibold mb-1">{t('auditSubmitted')}</summary>
                                                                        <pre className="audit-payload">{JSON.stringify(e.payload, null, 2)}</pre>
                                                                    </details>
                                                                )}
                                                                <div className="small text-muted mt-2">
                                                                    {e.method} {e.path}{e.record_id ? ` · #${e.record_id}` : ""}{e.user_agent ? ` · ${e.user_agent}` : ""}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                        {data.data.length === 0 && <tr><td colSpan={6} className="text-center text-muted py-5">{t('auditEmpty')}</td></tr>}
                                    </tbody>
                                </Table>
                            </div>
                        </div>
                    )}

                    {meta && meta.last_page > 1 && (
                        <div className="d-flex align-items-center justify-content-between mt-3 small text-muted">
                            <span>{t('notifShowing', {from: meta.from, to: meta.to, total: meta.total})}</span>
                            <ButtonGroup size="sm">
                                <Button variant="outline-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label={t('previous')}><ChevronLeft size={14} /></Button>
                                <Button variant="outline-secondary" disabled={page >= meta.last_page} onClick={() => setPage(p => p + 1)} aria-label={t('next')}><ChevronRight size={14} /></Button>
                            </ButtonGroup>
                        </div>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}
