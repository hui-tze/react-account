import {useState} from "react";
import {HelpNote} from "@/components/Display/HelpNote";
import {Alert, Badge, Button, Card, Form, Spinner, Table} from "react-bootstrap";
import {CheckCircle} from "react-feather";
import moment from "moment";
import {Link} from "@/components/Access/Guarded";
import {fxRevaluationApi} from "@/apis/requests/ledger-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useAccess} from "@/providers/access";
import {formatDate, formatRate} from "@/utils/display-format";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {accountLedgerPath, GL_JOURNALS_PATH} from "../gl-menu";
import {money, ReportPage} from "../shared/report-ui";

const lastMonthEnd = () => moment().subtract(1, "month").endOf("month").format("YYYY-MM-DD");

/**
 * Month-end revaluation of open foreign-currency receivables and payables at the closing rate.
 * Posts a journal on the date and its reversal the next day.
 */
export function FxRevaluationPage() {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {confirmAndExecute} = useConfirmAction();
    const {canModule} = useAccess();
    const [date, setDate] = useState(lastMonthEnd);
    const {data, error, isLoading, mutate} = fxRevaluationApi.usePreview(date || null);
    const {data: history, mutate: refreshHistory} = fxRevaluationApi.useHistory();
    const [posting, setPosting] = useState(false);
    const home = data?.home_currency ?? "";

    const post = () => confirmAndExecute(async () => {
        setPosting(true);
        try {
            const result = await fxRevaluationApi.post(date);
            notify.success(t('fxRevaluationPosted', {ref: result.journal.reference_no, reversal: result.reversal.reference_no}));
            await Promise.all([mutate(), refreshHistory()]);
        } catch (e) {
            notify.error(e);
        } finally {
            setPosting(false);
        }
    }, {text: t('fxRevaluationConfirm', {date: formatDate(date), amount: `${home} ${money(data?.total ?? 0, false)}`})});

    const ready = !!data && !data.posted && !data.missing_rates.length && data.accounts.length > 0;

    return (
        <ReportPage
            title={t('menu_FXRevaluation')}
            subtitle={t('fxRevaluationSubtitle', {date: formatDate(date)})}
            toolbar={(
                <>
                    <Form.Label className="mb-0 small text-muted">{t('fxRevaluationAsAt')}</Form.Label>
                    <Form.Control type="date" size="sm" value={date} onChange={(e) => setDate(e.target.value)} style={{maxWidth: 170}} />
                    {canModule("gl", "create") && (
                        <Button size="sm" onClick={() => void post()} disabled={!ready || posting}>
                            {posting ? <Spinner size="sm" className="me-1" /> : <CheckCircle size={14} className="me-1" />}{t('fxRevaluationPost')}
                        </Button>
                    )}
                </>
            )}
        >
            <HelpNote>{t('fxRevaluationHelp')}</HelpNote>
            {error ? <ConditionalError error={error} /> : isLoading || !data ? <div className="loader-pendulums my-5" /> : (
                <>
                    {data.posted && (
                        <Alert variant="success" className="py-2 small">
                            {t('fxRevaluationAlready')} <Link to={`${GL_JOURNALS_PATH}/${data.posted.id}`} className="fw-semibold">{data.posted.reference_no}</Link>
                        </Alert>
                    )}
                    {data.missing_rates.length > 0 && (
                        <Alert variant="warning" className="py-2 small">{t('fxRevaluationMissingRates', {list: data.missing_rates.join(", ")})}</Alert>
                    )}

                    <div className="d-flex flex-wrap gap-3 mb-3">
                        {data.rates.map(r => (
                            <Card key={r.currency_id} body className="py-1 px-2 small">
                                <span className="fw-semibold">1 {r.code} = {r.rate !== null ? formatRate(r.rate) : "?"} {home}</span>
                                {r.rate_date && <span className="text-muted ms-2">{r.source_label} · {formatDate(r.rate_date)}</span>}
                            </Card>
                        ))}
                    </div>

                    {!data.rows.length ? <p className="text-muted my-4">{t('fxRevaluationNothingOpen')}</p> : (
                        <div className="table-responsive mb-4">
                            <Table size="sm" className="mb-0 align-middle">
                                <thead>
                                    <tr>
                                        <th>{t('fxParty')}</th>
                                        <th>{t('referenceNo')}</th>
                                        <th className="text-end">{t('fxOpenForeign')}</th>
                                        <th className="text-end">{t('fxDocumentRate')}</th>
                                        <th className="text-end">{t('fxClosingRate')}</th>
                                        <th className="text-end">{t('fxCarrying', {code: home})}</th>
                                        <th className="text-end">{t('fxRevalued', {code: home})}</th>
                                        <th className="text-end">{t('fxGainLoss', {code: home})}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.rows.map(r => {
                                        // a debit to the receivable / payable is a gain either way (asset up, liability down)
                                        const gain = r.adjustment ?? 0;
                                        return (
                                            <tr key={`${r.trans_type}-${r.trans_id}`}>
                                                <td>
                                                    {r.party_name}
                                                    <div className="small text-muted">{r.party_kind === "customer" ? t('customer') : t('supplier')}</div>
                                                </td>
                                                <td>
                                                    <DocRef type={r.trans_type} id={r.trans_id} reference={r.reference_no} />
                                                    <div className="small text-muted">{formatDate(r.trans_date)}</div>
                                                </td>
                                                <td className="text-end text-nowrap">{r.currency_code} {formatDecimal(r.open)}</td>
                                                <td className="text-end">{formatRate(r.document_rate)}</td>
                                                <td className="text-end">{r.closing_rate !== null ? formatRate(r.closing_rate) : "?"}</td>
                                                <td className="text-end">{formatDecimal(r.carrying)}</td>
                                                <td className="text-end">{r.revalued !== null ? formatDecimal(r.revalued) : "-"}</td>
                                                <td className={`text-end fw-semibold ${gain > 0 ? "text-success" : gain < 0 ? "text-danger" : ""}`}>{money(gain)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </Table>
                        </div>
                    )}

                    {data.accounts.length > 0 && (
                        <Card body className="mb-4">
                            <h6 className="mb-2">{t('fxRevaluationJournal')}</h6>
                            <Table size="sm" className="mb-0">
                                <thead>
                                    <tr><th>{t('account')}</th><th className="text-end">{t('debit')}</th><th className="text-end">{t('credit')}</th></tr>
                                </thead>
                                <tbody>
                                    {data.accounts.map(a => (
                                        <tr key={a.account_id}>
                                            <td><Link to={accountLedgerPath(a.account_id)} className="fw-semibold">{a.account_code}</Link> <span className="text-muted">{a.account_name}</span></td>
                                            <td className="text-end">{a.amount > 0 ? formatDecimal(a.amount) : ""}</td>
                                            <td className="text-end">{a.amount < 0 ? formatDecimal(-a.amount) : ""}</td>
                                        </tr>
                                    ))}
                                    <tr>
                                        <td>{t('fxUnrealisedAccount')}</td>
                                        <td className="text-end">{data.total < 0 ? formatDecimal(-data.total) : ""}</td>
                                        <td className="text-end">{data.total > 0 ? formatDecimal(data.total) : ""}</td>
                                    </tr>
                                </tbody>
                            </Table>
                            <div className={`mt-2 fw-semibold ${data.total >= 0 ? "text-success" : "text-danger"}`}>
                                {data.total >= 0 ? t('fxNetGain', {amount: `${home} ${formatDecimal(data.total)}`}) : t('fxNetLoss', {amount: `${home} ${formatDecimal(-data.total)}`})}
                            </div>
                        </Card>
                    )}
                </>
            )}

            <h6 className="mt-2">{t('fxRevaluationHistory')}</h6>
            {!history?.length ? <p className="text-muted small">{t('fxRevaluationNone')}</p> : (
                <Table size="sm" className="mb-0">
                    <thead>
                        <tr><th>{t('fxRevaluationAsAt')}</th><th>{t('menu_AllJournals')}</th><th>{t('fxReversal')}</th><th className="text-end">{t('amount')}</th><th>{t('status')}</th></tr>
                    </thead>
                    <tbody>
                        {history.map(h => (
                            <tr key={h.id}>
                                <td>{formatDate(h.date)}</td>
                                <td><Link to={`${GL_JOURNALS_PATH}/${h.id}`}>{h.reference_no}</Link></td>
                                <td>{h.reversal ? <><Link to={`${GL_JOURNALS_PATH}/${h.reversal.id}`}>{h.reversal.reference_no}</Link> <span className="text-muted small">{formatDate(h.reversal.date)}</span></> : "-"}</td>
                                <td className="text-end">{formatDecimal(h.total_amount)}</td>
                                <td><Badge bg="light" className={h.status === "Voided" ? "badge-soft-danger" : "badge-soft-success"}>{h.status === "Voided" ? t('salesState_voided') : t('journalPosted')}</Badge></td>
                            </tr>
                        ))}
                    </tbody>
                </Table>
            )}
        </ReportPage>
    );
}
