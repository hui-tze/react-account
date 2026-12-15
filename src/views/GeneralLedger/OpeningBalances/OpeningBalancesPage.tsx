import {Fragment, useEffect, useMemo, useState} from "react";
import {HelpNote} from "@/components/Display/HelpNote";
import {Alert, Badge, Button, Card, Col, Form, InputGroup, Modal, Nav, Row, Spinner, Tab, Table} from "react-bootstrap";
import {Download, Edit2, Plus, Save, Trash2, Upload} from "react-feather";
import {openingBalanceApi} from "@/apis/requests/ledger-api";
import type {OpeningAccountRow, OpeningBalances, OpeningBankRow, OpeningPartyItem, OpeningPartyRequest} from "@/apis/models/ledger";
import {useGetCustomerOptions} from "@/apis/requests/customer-api";
import {useGetCustomerBranches} from "@/apis/requests/customer-branch-api";
import {useGetSupplierOptions} from "@/apis/requests/supplier-api";
import {useGetCurrencyOptions} from "@/apis/requests/currency-api";
import {useGetExchangeRate} from "@/apis/requests/sales-lookup-api";
import {Link} from "@/components/Access/Guarded";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {RequestError} from "@/lib/request-util/exception";
import {useAccess} from "@/providers/access";
import {formatDate, formatRate} from "@/utils/display-format";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {GL_JOURNALS_PATH} from "../gl-menu";
import {ReportPage} from "../shared/report-ui";

type Side = "customers" | "suppliers";
type Errors = Record<string, string>;

/** Field → first message of a 422 response. */
function serverErrors(e: unknown): Errors {
    if (!(e instanceof RequestError)) return {};
    const errors = (e.requestException as unknown as {errors?: Record<string, string[]>}).errors ?? {};
    const out: Errors = {};
    Object.entries(errors).forEach(([k, v]) => { out[k] = v?.[0] ?? ""; });
    return out;
}

const num = (v: string) => (v.trim() === "" ? null : Number(v));

/**
 * Opening balances when moving over from a previous system: everything is posted on one opening
 * date against one opening balance (equity) account.
 *  - Accounts: the old trial balance, typed per account; receivable, payable and bank accounts
 *    are filled by the other tabs;
 *  - Customers / Suppliers: each invoice / bill still open and each credit still unapplied, so
 *    they age, show on statements and can be paid here;
 *  - Bank accounts: the balance of each account, which also starts its bank register.
 * Once everything is in, the difference is zero.
 */
export function OpeningBalancesPage() {
    const {t} = useSmartTranslation();
    const {canModule} = useAccess();
    const {data, error, isLoading, mutate} = openingBalanceApi.use();
    const canEdit = canModule("settings_gl", "edit");
    const [tab, setTab] = useState("accounts");

    // the response is always the whole page: put it straight into the cache
    const apply = async (next: OpeningBalances) => { await mutate(next, {revalidate: false}); };

    if (error) return <ReportPage title={t('menu_OpeningBalances')}><ConditionalError error={error} /></ReportPage>;
    if (isLoading || !data) return <ReportPage title={t('menu_OpeningBalances')}><div className="loader-pendulums my-5" /></ReportPage>;

    const home = data.home_currency ?? "";
    const ready = !!data.date && !!data.account_id;
    const balanced = Math.abs(data.totals.difference) < 0.005;

    return (
        <ReportPage title={t('menu_OpeningBalances')} subtitle={data.date ? t('obSubtitle', {date: formatDate(data.date)}) : t('obSubtitleNoDate')}>
            <HelpNote>{t('obHelp')}</HelpNote>

            <SetupCard data={data} canEdit={canEdit} onSaved={apply} />

            {ready && (
                <>
                    <div className="d-flex flex-wrap align-items-center gap-2 my-3">
                        <div className="border rounded px-3 py-2 small"><span className="text-muted">{t('totalDebit')}</span> <span className="fw-semibold ms-1">{home} {formatDecimal(data.totals.debit)}</span></div>
                        <div className="border rounded px-3 py-2 small"><span className="text-muted">{t('totalCredit')}</span> <span className="fw-semibold ms-1">{home} {formatDecimal(data.totals.credit)}</span></div>
                        <div className={`border rounded px-3 py-2 small ${balanced ? "border-success" : "border-warning"}`}>
                            <span className="text-muted">{t('obDifference')}</span>{" "}
                            <span className={`fw-semibold ms-1 ${balanced ? "text-success" : "text-warning"}`}>{home} {formatDecimal(data.totals.difference)}</span>
                            <span className="text-muted ms-2">{balanced ? t('obBalanced') : t('obNotBalanced')}</span>
                        </div>
                        {data.journal && (
                            <div className="border rounded px-3 py-2 small">
                                <span className="text-muted">{t('obJournal')}</span> <Link to={`${GL_JOURNALS_PATH}/${data.journal.id}`} className="fw-semibold ms-1">{data.journal.reference_no}</Link>
                            </div>
                        )}
                    </div>

                    <Tab.Container activeKey={tab} onSelect={(k) => setTab(k ?? "accounts")}>
                        <Nav variant="tabs" className="mb-3 d-print-none">
                            <Nav.Item><Nav.Link eventKey="accounts">{t('obTabAccounts')}</Nav.Link></Nav.Item>
                            <Nav.Item><Nav.Link eventKey="customers">{t('obTabCustomers')} <Badge bg="light" className="text-dark">{data.customers.length}</Badge></Nav.Link></Nav.Item>
                            <Nav.Item><Nav.Link eventKey="suppliers">{t('obTabSuppliers')} <Badge bg="light" className="text-dark">{data.suppliers.length}</Badge></Nav.Link></Nav.Item>
                            <Nav.Item><Nav.Link eventKey="banks">{t('obTabBanks')}</Nav.Link></Nav.Item>
                        </Nav>
                        <Tab.Content>
                            <Tab.Pane eventKey="accounts"><AccountsGrid data={data} canEdit={canEdit} onSaved={apply} onGoTo={setTab} /></Tab.Pane>
                            <Tab.Pane eventKey="customers"><PartyItems side="customers" data={data} canEdit={canEdit} onSaved={apply} /></Tab.Pane>
                            <Tab.Pane eventKey="suppliers"><PartyItems side="suppliers" data={data} canEdit={canEdit} onSaved={apply} /></Tab.Pane>
                            <Tab.Pane eventKey="banks"><BankBalances data={data} canEdit={canEdit} onSaved={apply} /></Tab.Pane>
                        </Tab.Content>
                    </Tab.Container>
                </>
            )}
            {!ready && !canEdit && <p className="text-muted">{t('obNotSetUp')}</p>}
        </ReportPage>
    );
}

/** Opening date + opening balance account. Changing them later moves everything already entered. */
function SetupCard({data, canEdit, onSaved}: {data: OpeningBalances, canEdit: boolean, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const [date, setDate] = useState(data.date ?? "");
    const [accountId, setAccountId] = useState<number | null>(data.account_id);
    const [errors, setErrors] = useState<Errors>({});
    const [saving, setSaving] = useState(false);
    useEffect(() => { setDate(data.date ?? ""); setAccountId(data.account_id); }, [data.date, data.account_id]);

    const choices = data.accounts.filter(a => a.kind === "ledger" || a.kind === "equity");
    const changed = date !== (data.date ?? "") || accountId !== data.account_id;

    const save = async () => {
        if (!date || !accountId) return;
        setSaving(true);
        setErrors({});
        try {
            await onSaved(await openingBalanceApi.setup({date, account_id: accountId}));
            notify.success(t('obSetupSaved'));
        } catch (e) {
            setErrors(serverErrors(e));
            notify.error(e);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card body>
            <Row className="g-3 align-items-end">
                <Col md={3}>
                    <Form.Label className="require-label">{t('obDate')}</Form.Label>
                    <Form.Control type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!canEdit} isInvalid={!!errors.date} />
                    <Form.Control.Feedback type="invalid">{errors.date}</Form.Control.Feedback>
                </Col>
                <Col md={5}>
                    <Form.Label className="require-label">{t('obAccount')}</Form.Label>
                    <Form.Select value={accountId ?? ""} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : null)} disabled={!canEdit} isInvalid={!!errors.account_id}>
                        <option value="">{t('pleaseSelect')}</option>
                        {choices.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type="invalid">{errors.account_id}</Form.Control.Feedback>
                </Col>
                {canEdit && (
                    <Col md="auto">
                        <Button onClick={() => void save()} disabled={!date || !accountId || !changed || saving}>
                            {saving ? <Spinner size="sm" className="me-1" /> : <Save size={14} className="me-1" />}{t('save')}
                        </Button>
                    </Col>
                )}
                <Col xs={12} className="small text-muted">{t('obSetupHint')}</Col>
            </Row>
        </Card>
    );
}

/** The old trial balance, one debit / credit per account. */
function AccountsGrid({data, canEdit, onSaved, onGoTo}: {data: OpeningBalances, canEdit: boolean, onSaved: (d: OpeningBalances) => Promise<void>, onGoTo: (tab: string) => void}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const initial = useMemo(() => {
        const rows: Record<number, {debit: string, credit: string}> = {};
        data.accounts.filter(a => a.kind === "ledger").forEach(a => { rows[a.id] = {debit: a.debit ? String(a.debit) : "", credit: a.credit ? String(a.credit) : ""}; });
        return rows;
    }, [data.accounts]);
    const [values, setValues] = useState<Record<number, {debit: string, credit: string}>>(initial);
    const [errors, setErrors] = useState<Errors>({});
    const [saving, setSaving] = useState(false);
    const [filter, setFilter] = useState("");
    useEffect(() => setValues(initial), [initial]);

    const dirty = Object.entries(values).some(([id, v]) => (Number(v.debit) || 0) !== (Number(initial[Number(id)]?.debit) || 0) || (Number(v.credit) || 0) !== (Number(initial[Number(id)]?.credit) || 0));
    const shown = data.accounts.filter(a => !filter || `${a.code} ${a.name}`.toLowerCase().includes(filter.toLowerCase()));
    const byClass = shown.reduce<Record<string, OpeningAccountRow[]>>((acc, a) => { (acc[a.class ?? "-"] ??= []).push(a); return acc; }, {});

    // live totals: typed rows as entered, the rest as saved; the balancing account takes the difference
    const typed = (a: OpeningAccountRow) => a.kind === "ledger" ? (Number(values[a.id]?.debit) || 0) - (Number(values[a.id]?.credit) || 0) : a.debit - a.credit;
    const others = data.accounts.filter(a => a.kind !== "equity");
    const debit = others.reduce((s, a) => s + Math.max(typed(a), 0), 0);
    const credit = others.reduce((s, a) => s + Math.max(-typed(a), 0), 0);
    const difference = Math.round((debit - credit) * 100) / 100;

    const save = async () => {
        setSaving(true);
        setErrors({});
        const lines = Object.entries(values).map(([id, v]) => ({account_id: Number(id), debit: num(v.debit), credit: num(v.credit)}));
        try {
            await onSaved(await openingBalanceApi.ledger(lines));
            notify.success(t('obAccountsSaved'));
        } catch (e) {
            // lines.N.* → the account of line N
            const raw = serverErrors(e);
            const mapped: Errors = {};
            Object.entries(raw).forEach(([k, msg]) => {
                const m = /^lines\.(\d+)\./.exec(k);
                if (m) mapped[String(lines[Number(m[1])]?.account_id)] = msg; else mapped[k] = msg;
            });
            setErrors(mapped);
            notify.error(e);
        } finally {
            setSaving(false);
        }
    };

    const set = (id: number, side: "debit" | "credit", value: string) =>
        setValues(prev => ({...prev, [id]: {...(prev[id] ?? {debit: "", credit: ""}), [side]: value, ...(value ? {[side === "debit" ? "credit" : "debit"]: ""} : {})}}));

    const source = (a: OpeningAccountRow) => {
        const tabs: Record<string, [string, string]> = {customers: ["customers", t('obFromCustomers')], suppliers: ["suppliers", t('obFromSuppliers')], bank: ["banks", t('obFromBanks')]};
        if (a.kind === "equity") return <Badge bg="light" className="badge-soft-primary">{t('obBalancingAccount')}</Badge>;
        const [tab, label] = tabs[a.kind] ?? [];
        return tab ? <Button variant="link" size="sm" className="p-0 small" onClick={() => onGoTo(tab)}>{label}</Button> : null;
    };

    return (
        <>
            <div className="d-flex flex-wrap gap-2 align-items-center mb-2 d-print-none">
                <Form.Control size="sm" placeholder={t('search')} value={filter} onChange={(e) => setFilter(e.target.value)} style={{maxWidth: 260}} />
                <span className="small text-muted">{t('obAccountsHint')}</span>
                {canEdit && (
                    <Button size="sm" className="ms-auto" onClick={() => void save()} disabled={!dirty || saving}>
                        {saving ? <Spinner size="sm" className="me-1" /> : <Save size={14} className="me-1" />}{t('obSaveAccounts')}
                    </Button>
                )}
            </div>
            {errors.lines && <Alert variant="danger" className="py-2 small">{errors.lines}</Alert>}
            <div className="table-responsive">
                <Table size="sm" className="align-middle">
                    <thead>
                        <tr><th style={{width: 120}}>{t('code')}</th><th>{t('account')}</th><th style={{width: 170}} className="text-end">{t('debit')}</th><th style={{width: 170}} className="text-end">{t('credit')}</th></tr>
                    </thead>
                    <tbody>
                        {Object.entries(byClass).map(([cls, rows]) => (
                            <Fragment key={cls}>
                                <tr className="table-light"><td colSpan={4} className="fw-semibold small text-uppercase">{cls}</td></tr>
                                {rows.map(a => {
                                    const v = values[a.id] ?? {debit: "", credit: ""};
                                    const editable = canEdit && a.kind === "ledger";
                                    const equity = a.kind === "equity";
                                    return (
                                        <tr key={a.id}>
                                            <td className="fw-semibold">{a.code}</td>
                                            <td>
                                                {a.name} <span className="ms-1">{source(a)}</span>
                                                {errors[String(a.id)] && <div className="small text-danger">{errors[String(a.id)]}</div>}
                                            </td>
                                            {editable ? (
                                                <>
                                                    <td><Form.Control size="sm" type="number" step="0.01" min={0} className="text-end" value={v.debit} onChange={(e) => set(a.id, "debit", e.target.value)} isInvalid={!!errors[String(a.id)]} /></td>
                                                    <td><Form.Control size="sm" type="number" step="0.01" min={0} className="text-end" value={v.credit} onChange={(e) => set(a.id, "credit", e.target.value)} isInvalid={!!errors[String(a.id)]} /></td>
                                                </>
                                            ) : equity ? (
                                                <>
                                                    <td className="text-end text-muted">{difference < 0 ? formatDecimal(-difference) : ""}</td>
                                                    <td className="text-end text-muted">{difference > 0 ? formatDecimal(difference) : ""}</td>
                                                </>
                                            ) : (
                                                <>
                                                    <td className="text-end">{(a.kind === "ledger" ? Number(v.debit) : a.debit) ? formatDecimal(a.kind === "ledger" ? Number(v.debit) : a.debit) : ""}</td>
                                                    <td className="text-end">{(a.kind === "ledger" ? Number(v.credit) : a.credit) ? formatDecimal(a.kind === "ledger" ? Number(v.credit) : a.credit) : ""}</td>
                                                </>
                                            )}
                                        </tr>
                                    );
                                })}
                            </Fragment>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr className="fw-semibold">
                            <td colSpan={2}>{t('total')}</td>
                            <td className="text-end">{formatDecimal(debit)}</td>
                            <td className="text-end">{formatDecimal(credit)}</td>
                        </tr>
                        <tr>
                            <td colSpan={2} className={Math.abs(difference) < 0.005 ? "text-success" : "text-warning"}>{t('obDifference')}{Math.abs(difference) < 0.005 ? ` · ${t('obBalanced')}` : ""}</td>
                            <td colSpan={2} className={`text-end fw-semibold ${Math.abs(difference) < 0.005 ? "text-success" : "text-warning"}`}>{formatDecimal(difference)}</td>
                        </tr>
                    </tfoot>
                </Table>
            </div>
        </>
    );
}

/** Customers' open invoices / credits, or suppliers' open bills / credits. */
function PartyItems({side, data, canEdit, onSaved}: {side: Side, data: OpeningBalances, canEdit: boolean, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {confirmAndExecute} = useConfirmAction();
    const [editing, setEditing] = useState<OpeningPartyItem | "new" | null>(null);
    const [importing, setImporting] = useState(false);
    const items = side === "customers" ? data.customers : data.suppliers;
    const home = data.home_currency ?? "";
    const owed = items.reduce((s, i) => s + (i.kind === "credit" ? -i.home_amount : i.home_amount), 0);

    const remove = (item: OpeningPartyItem) => confirmAndExecute(async () => {
        try {
            await onSaved(await openingBalanceApi.removeParty(side, item.id));
        } catch (e) {
            notify.error(e);
        }
    }, {text: t('obRemoveConfirm', {ref: item.reference_no})});

    return (
        <>
            <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
                <span className="small text-muted">{side === "customers" ? t('obCustomersHint') : t('obSuppliersHint')}</span>
                {canEdit && (
                    <div className="ms-auto d-flex gap-2 d-print-none">
                        <Button size="sm" variant="outline-primary" onClick={() => setImporting(true)}><Upload size={14} className="me-1" />{t('obImportCsv')}</Button>
                        <Button size="sm" onClick={() => setEditing("new")}><Plus size={14} className="me-1" />{t('obAddItem')}</Button>
                    </div>
                )}
            </div>
            {!items.length ? <p className="text-muted my-4">{t('obNoItems')}</p> : (
                <div className="table-responsive">
                    <Table size="sm" className="align-middle">
                        <thead>
                            <tr>
                                <th>{side === "customers" ? t('customer') : t('supplier')}</th>
                                <th>{t('obItemKind')}</th>
                                <th>{t('referenceNo')}</th>
                                <th>{t('date')}</th>
                                <th>{t('dueDate')}</th>
                                <th className="text-end">{t('amount')}</th>
                                <th className="text-end">{t('exchangeRate')}</th>
                                <th className="text-end">{home}</th>
                                <th className="text-end">{t('obApplied')}</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {items.map(i => (
                                <tr key={i.id}>
                                    <td>{i.customer_name ?? i.supplier_name}{i.branch_name && i.branch_name !== i.customer_name && <div className="small text-muted">{i.branch_name}</div>}</td>
                                    <td><Badge bg="light" className={i.kind === "credit" ? "badge-soft-success" : "badge-soft-primary"}>{t(i.kind === "credit" ? 'obKindCredit' : side === "customers" ? 'obKindInvoice' : 'obKindBill')}</Badge></td>
                                    <td className="fw-semibold text-nowrap">{i.reference_no}</td>
                                    <td className="text-nowrap">{formatDate(i.trans_date)}</td>
                                    <td className="text-nowrap">{i.kind === "credit" ? "" : formatDate(i.due_date)}</td>
                                    <td className="text-end text-nowrap">{i.currency} {formatDecimal(i.amount)}</td>
                                    <td className="text-end">{i.exchange_rate !== 1 ? formatRate(i.exchange_rate) : ""}</td>
                                    <td className="text-end">{formatDecimal(i.home_amount)}</td>
                                    <td className="text-end">{i.allocated ? formatDecimal(i.allocated) : ""}</td>
                                    <td className="text-end text-nowrap d-print-none">
                                        {canEdit && (
                                            <>
                                                <Button variant="link" size="sm" className="p-0 me-2" onClick={() => setEditing(i)} title={t('edit')}><Edit2 size={14} /></Button>
                                                <Button variant="link" size="sm" className="p-0 text-danger" onClick={() => void remove(i)} disabled={i.allocated > 0} title={i.allocated > 0 ? t('obAppliedCantRemove') : t('delete')}><Trash2 size={14} /></Button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr className="fw-semibold">
                                <td colSpan={7}>{side === "customers" ? t('obCustomersOwe') : t('obWeOweSuppliers')}</td>
                                <td className="text-end">{formatDecimal(owed)}</td>
                                <td colSpan={2} />
                            </tr>
                        </tfoot>
                    </Table>
                </div>
            )}
            {editing && <PartyItemModal side={side} data={data} item={editing === "new" ? null : editing} onHide={() => setEditing(null)} onSaved={onSaved} />}
            {importing && <ImportModal side={side} data={data} onHide={() => setImporting(false)} onSaved={onSaved} />}
        </>
    );
}

// headings + two example rows; the server also accepts the aliases listed in OpeningBalanceCsv
const CSV_TEMPLATES: Record<Side, string> = {
    customers: "customer,branch,type,reference_no,date,due_date,amount,exchange_rate,remarks\n"
        + "ABC Trading Sdn Bhd,,invoice,INV-00123,2024-11-15,2024-12-15,1250.00,,\n"
        + "ABC Trading Sdn Bhd,,credit,OR-00045,2024-12-20,,300.00,,Unapplied payment\n",
    suppliers: "supplier,type,reference_no,date,due_date,amount,exchange_rate,remarks\n"
        + "S0001,bill,B-7781,2024-11-30,2024-12-30,980.00,,\n"
        + "S0001,credit,CN-112,2024-12-10,,50.00,,Returned goods\n",
};

/** Adds many open items from a CSV in one go: all rows are saved, or — if any row is wrong — none, with every problem listed. */
function ImportModal({side, data, onHide, onSaved}: {side: Side, data: OpeningBalances, onHide: () => void, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const [file, setFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);
    const [problems, setProblems] = useState<string[]>([]);

    const downloadTemplate = () => {
        const url = URL.createObjectURL(new Blob([CSV_TEMPLATES[side]], {type: "text/csv;charset=utf-8"}));
        const a = document.createElement("a");
        a.href = url;
        a.download = `opening-${side}-template.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const upload = async () => {
        if (!file) return;
        setSaving(true);
        setProblems([]);
        try {
            const result = await openingBalanceApi.importParty(side, await file.text());
            await onSaved(result);
            notify.success(t('obImported', {count: result.imported}));
            onHide();
        } catch (e) {
            const raw = e instanceof RequestError ? (e.requestException as unknown as {errors?: Record<string, string[]>}).errors ?? {} : {};
            const list = Object.values(raw).reduce<string[]>((all, v) => all.concat(v ?? []), []);
            if (list.length) setProblems(list); else notify.error(e);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show onHide={onHide} size="lg">
            <Modal.Header closeButton><Modal.Title as="h5">{side === "customers" ? t('obImportCustomersTitle') : t('obImportSuppliersTitle')}</Modal.Title></Modal.Header>
            <Modal.Body>
                <ol className="small ps-3 mb-3">
                    <li>
                        {t('obImportStep1')}{" "}
                        <Button variant="link" size="sm" className="p-0 align-baseline" onClick={downloadTemplate}><Download size={13} className="me-1" />{t('obDownloadTemplate')}</Button>
                    </li>
                    <li>{side === "customers" ? t('obImportStep2Customers') : t('obImportStep2Suppliers')}</li>
                    <li>{t('obImportStep3', {date: formatDate(data.date)})}</li>
                </ol>
                <Form.Group>
                    <Form.Control type="file" accept=".csv,.txt,text/csv" onChange={(e) => { setFile((e.target as HTMLInputElement).files?.[0] ?? null); setProblems([]); }} />
                </Form.Group>
                <div className="small text-muted mt-2">{t('obImportAllOrNothing')}</div>
                {problems.length > 0 && (
                    <Alert variant="danger" className="mt-3 mb-0 small">
                        <div className="fw-semibold mb-1">{t('obImportProblems')}</div>
                        <ul className="mb-0 ps-3" style={{maxHeight: 240, overflowY: "auto"}}>
                            {problems.map((p, i) => <li key={i}>{p}</li>)}
                        </ul>
                    </Alert>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" onClick={onHide}>{t('cancel')}</Button>
                <Button onClick={() => void upload()} disabled={!file || saving}>
                    {saving ? <Spinner size="sm" /> : <><Upload size={14} className="me-1" />{t('obImport')}</>}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

function PartyItemModal({side, data, item, onHide, onSaved}: {side: Side, data: OpeningBalances, item: OpeningPartyItem | null, onHide: () => void, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const customersSide = side === "customers";
    const {data: customers} = useGetCustomerOptions();
    const {data: suppliers} = useGetSupplierOptions();
    const {data: currencies} = useGetCurrencyOptions();
    const [form, setForm] = useState({
        kind: item?.kind ?? (customersSide ? "invoice" : "bill"),
        party_id: (customersSide ? item?.customer_id : item?.supplier_id) ?? null as number | null,
        branch_id: item?.branch_id ?? null as number | null,
        reference_no: item?.reference_no ?? "",
        trans_date: item?.trans_date ?? data.date ?? "",
        due_date: item?.due_date ?? "",
        amount: item ? String(item.amount) : "",
        exchange_rate: item && item.exchange_rate !== 1 ? String(item.exchange_rate) : "",
        remarks: item?.remarks ?? "",
    });
    const [errors, setErrors] = useState<Errors>({});
    const [saving, setSaving] = useState(false);
    const {data: branches} = useGetCustomerBranches(customersSide ? form.party_id : null);

    const parties = (customersSide ? customers : suppliers) ?? [];
    const party = parties.find(p => p.id === form.party_id);
    const currency = currencies?.find(c => c.id === party?.currency_id);
    // foreign: the rate table's rate on the opening date fills in an empty rate
    const {data: rate} = useGetExchangeRate(party?.currency_id ?? null, data.date);
    const foreign = !!rate && !rate.is_home;
    useEffect(() => {
        if (foreign && !form.exchange_rate && rate?.rate) setForm(f => ({...f, exchange_rate: String(rate.rate)}));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [foreign, rate?.rate]);

    const set = (key: keyof typeof form, value: string | number | null) => setForm(f => ({...f, [key]: value}));
    const isCredit = form.kind === "credit";

    const save = async () => {
        setSaving(true);
        setErrors({});
        const request: OpeningPartyRequest = {
            kind: form.kind as OpeningPartyRequest["kind"],
            ...(customersSide ? {customer_id: form.party_id, branch_id: form.branch_id} : {supplier_id: form.party_id}),
            reference_no: form.reference_no.trim(),
            trans_date: form.trans_date,
            due_date: isCredit ? null : (form.due_date || null),
            amount: num(form.amount),
            exchange_rate: foreign ? num(form.exchange_rate) : null,
            remarks: form.remarks.trim() || null,
        };
        try {
            await onSaved(await openingBalanceApi.saveParty(side, item?.id ?? null, request));
            onHide();
        } catch (e) {
            const raw = serverErrors(e);
            setErrors({...raw, party_id: raw.customer_id ?? raw.supplier_id ?? raw.branch_id ?? ""});
            notify.error(e);
        } finally {
            setSaving(false);
        }
    };

    const invalid = (k: string) => !!errors[k];
    const feedback = (k: string) => <Form.Control.Feedback type="invalid">{errors[k]}</Form.Control.Feedback>;

    return (
        <Modal show onHide={onHide} size="lg">
            <Modal.Header closeButton><Modal.Title as="h5">{item ? t('obEditItem') : t('obAddItem')}</Modal.Title></Modal.Header>
            <Modal.Body>
                <Row className="g-3">
                    <Col xs={12}>
                        <Form.Check inline type="radio" id="ob-kind-charge" label={t(customersSide ? 'obKindInvoiceLong' : 'obKindBillLong')}
                            checked={!isCredit} onChange={() => set("kind", customersSide ? "invoice" : "bill")} />
                        <Form.Check inline type="radio" id="ob-kind-credit" label={t(customersSide ? 'obKindCustomerCreditLong' : 'obKindSupplierCreditLong')}
                            checked={isCredit} onChange={() => set("kind", "credit")} />
                        {errors.kind && <div className="small text-danger">{errors.kind}</div>}
                    </Col>
                    <Col md={customersSide && (branches?.length ?? 0) > 1 ? 6 : 12}>
                        <Form.Label className="require-label">{customersSide ? t('customer') : t('supplier')}</Form.Label>
                        <Form.Select value={form.party_id ?? ""} onChange={(e) => { set("party_id", e.target.value ? Number(e.target.value) : null); set("branch_id", null); set("exchange_rate", ""); }} isInvalid={invalid("party_id")}>
                            <option value="">{t('pleaseSelect')}</option>
                            {parties.filter(p => p.status === "active" || p.id === form.party_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </Form.Select>
                        {feedback("party_id")}
                    </Col>
                    {customersSide && (branches?.length ?? 0) > 1 && (
                        <Col md={6}>
                            <Form.Label>{t('branch')}</Form.Label>
                            <Form.Select value={form.branch_id ?? ""} onChange={(e) => set("branch_id", e.target.value ? Number(e.target.value) : null)}>
                                <option value="">{t('obFirstBranch')}</option>
                                {(branches ?? []).filter(b => b.status === "active").map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                            </Form.Select>
                        </Col>
                    )}
                    <Col md={6}>
                        <Form.Label className="require-label">{t(customersSide ? 'obOldDocNo' : 'obSupplierDocNo')}</Form.Label>
                        <Form.Control value={form.reference_no} maxLength={255} onChange={(e) => set("reference_no", e.target.value)} isInvalid={invalid("reference_no")} />
                        {feedback("reference_no")}
                    </Col>
                    <Col md={3}>
                        <Form.Label className="require-label">{t('date')}</Form.Label>
                        <Form.Control type="date" value={form.trans_date} max={data.date ?? undefined} onChange={(e) => set("trans_date", e.target.value)} isInvalid={invalid("trans_date")} />
                        {feedback("trans_date")}
                    </Col>
                    {!isCredit && (
                        <Col md={3}>
                            <Form.Label>{t('dueDate')}</Form.Label>
                            <Form.Control type="date" value={form.due_date} onChange={(e) => set("due_date", e.target.value)} isInvalid={invalid("due_date")} />
                            {feedback("due_date")}
                        </Col>
                    )}
                    <Col md={6}>
                        <Form.Label className="require-label">{t('obAmountOutstanding')}{currency ? ` (${currency.code})` : ""}</Form.Label>
                        <Form.Control type="number" step="0.01" min={0} value={form.amount} onChange={(e) => set("amount", e.target.value)} isInvalid={invalid("amount")} />
                        {feedback("amount")}
                        <Form.Text className="text-muted">{t('obAmountHint')}</Form.Text>
                    </Col>
                    {foreign && (
                        <Col md={6}>
                            <Form.Label className="require-label">{t('fxRateLabel', {code: currency?.code ?? "", home: data.home_currency ?? ""})}</Form.Label>
                            <InputGroup hasValidation>
                                <Form.Control type="number" step="0.000001" min={0} value={form.exchange_rate} onChange={(e) => set("exchange_rate", e.target.value)} isInvalid={invalid("exchange_rate")} />
                                {feedback("exchange_rate")}
                            </InputGroup>
                            <Form.Text className="text-muted">
                                {t('obRateHint')}
                                {Number(form.amount) > 0 && Number(form.exchange_rate) > 0 && <> · {data.home_currency} {formatDecimal(Number(form.amount) * Number(form.exchange_rate))}</>}
                            </Form.Text>
                        </Col>
                    )}
                    <Col xs={12}>
                        <Form.Label>{t('notes')}</Form.Label>
                        <Form.Control as="textarea" rows={2} value={form.remarks} onChange={(e) => set("remarks", e.target.value)} />
                    </Col>
                </Row>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" onClick={onHide}>{t('cancel')}</Button>
                <Button onClick={() => void save()} disabled={saving || !form.party_id || !form.reference_no.trim() || !form.trans_date || !(Number(form.amount) > 0)}>
                    {saving && <Spinner size="sm" className="me-1" />}{t('save')}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

/** Each bank account's balance on the opening date, in its own currency. */
function BankBalances({data, canEdit, onSaved}: {data: OpeningBalances, canEdit: boolean, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const home = data.home_currency ?? "";
    return (
        <>
            <p className="small text-muted mb-2">{t('obBanksHint')}</p>
            {!data.banks.length ? <p className="text-muted my-4">{t('obNoBanks')}</p> : (
                <div className="table-responsive">
                    <Table size="sm" className="align-middle">
                        <thead>
                            <tr><th>{t('bankAccount')}</th><th style={{width: 200}} className="text-end">{t('obBankBalance')}</th><th style={{width: 160}} className="text-end">{t('exchangeRate')}</th><th className="text-end">{home}</th><th /></tr>
                        </thead>
                        <tbody>
                            {data.banks.map(b => <BankRow key={b.bank_account_id} bank={b} date={data.date} canEdit={canEdit} onSaved={onSaved} />)}
                        </tbody>
                    </Table>
                </div>
            )}
        </>
    );
}

function BankRow({bank, date, canEdit, onSaved}: {bank: OpeningBankRow, date: string | null, canEdit: boolean, onSaved: (d: OpeningBalances) => Promise<void>}) {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const [amount, setAmount] = useState(bank.amount ? String(bank.amount) : "");
    const [rateValue, setRateValue] = useState(bank.exchange_rate && bank.exchange_rate !== 1 ? String(bank.exchange_rate) : "");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const {data: rate} = useGetExchangeRate(bank.currency_id, date);
    const foreign = !!rate && !rate.is_home;
    useEffect(() => { setAmount(bank.amount ? String(bank.amount) : ""); }, [bank.amount]);
    useEffect(() => {
        if (foreign && !rateValue && rate?.rate) setRateValue(String(rate.rate));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [foreign, rate?.rate]);

    const changed = (Number(amount) || 0) !== bank.amount || (foreign && bank.amount !== 0 && Number(rateValue) !== bank.exchange_rate);
    const preview = (Number(amount) || 0) * (foreign ? Number(rateValue) || 0 : 1);
    const save = async () => {
        setSaving(true);
        setError("");
        try {
            await onSaved(await openingBalanceApi.bank(bank.bank_account_id, {amount: Number(amount) || 0, exchange_rate: foreign ? num(rateValue) : null}));
            notify.success(t('obBankSaved', {name: bank.account_name ?? ""}));
        } catch (e) {
            const errors = serverErrors(e);
            setError(Object.values(errors)[0] ?? "");
            notify.error(e);
        } finally {
            setSaving(false);
        }
    };
    const editable = canEdit && !bank.reconciled;

    return (
        <tr>
            <td>
                <span className="fw-semibold">{bank.account_name}</span> <span className="text-muted small">{bank.account_number}</span>
                {bank.reconciled && <div className="small text-muted">{t('obBankReconciled')}</div>}
                {error && <div className="small text-danger">{error}</div>}
            </td>
            <td>
                <InputGroup size="sm">
                    <InputGroup.Text>{bank.currency}</InputGroup.Text>
                    <Form.Control type="number" step="0.01" className="text-end" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!editable} />
                </InputGroup>
            </td>
            <td>{foreign ? <Form.Control size="sm" type="number" step="0.000001" min={0} className="text-end" value={rateValue} onChange={(e) => setRateValue(e.target.value)} disabled={!editable} /> : ""}</td>
            <td className="text-end">
                {/* unsaved: a preview at the rate on screen */}
                {changed ? <span className="text-muted">{formatDecimal(preview)}</span> : bank.amount ? formatDecimal(bank.home_amount) : ""}
            </td>
            <td className="text-end d-print-none">
                {editable && <Button size="sm" variant="outline-primary" onClick={() => void save()} disabled={!changed || saving}>{saving ? <Spinner size="sm" /> : t('save')}</Button>}
            </td>
        </tr>
    );
}
