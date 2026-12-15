import {useState} from "react";
import {Alert, Badge, Spinner, Table} from "react-bootstrap";
import {Calendar, CheckCircle, Play} from "react-feather";
import SimpleBar from "simplebar-react";
import {useSWRConfig} from "swr";
import {ActionButton, Link} from "@/components/Access/Guarded";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDate} from "@/utils/display-format";
import {ApiEndpoint} from "@/config";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {money} from "@/views/GeneralLedger/shared/report-ui";
import {fixedAssetApi} from "@/apis/requests/fixed-asset-api";
import {assetPath} from "../assets-menu";
import {monthLabel, PostedBadge} from "../fa-ui";

/**
 * Monthly depreciation: what the next month's run will charge, asset by asset, a button to post
 * it, and the runs posted so far. Runs go month by month; assets that missed months (back-dated)
 * are caught up in the next run.
 */
export function DepreciationPage() {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {mutate} = useSWRConfig();
    const {data: preview, error} = fixedAssetApi.usePreview(null);
    const runs = fixedAssetApi.useDocuments("asset_depreciation", new URLSearchParams({page: "1", per_page: "24"}));
    const [posting, setPosting] = useState(false);

    const refresh = () => mutate((key) => typeof key === "string" && key.startsWith(`${ApiEndpoint}/fixed-asset`));

    const post = async () => {
        if (!preview?.month) {
            return;
        }
        setPosting(true);
        try {
            const doc = await fixedAssetApi.depreciate({month: preview.month});
            notify.success(t('fa_runPosted', {month: preview.month_label, ref: doc.reference_no}));
            await refresh();
        } catch (e) {
            notify.error(e);
        } finally {
            setPosting(false);
        }
    };

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid py-3">
                    <div className="fxa-run-head mb-3">
                        <span className="fxa-run-icon"><Calendar size={22} /></span>
                        <div className="flex-grow-1 min-w-0">
                            <div className="small text-muted">{t('fa_nextRun')}</div>
                            <h4 className="mb-0">{preview?.month ? preview.month_label : "-"}</h4>
                            <div className="small text-muted">
                                {preview?.last_run ? t('fa_lastRun', {month: monthLabel(preview.last_run)}) : t('fa_noRunsYet')}
                            </div>
                        </div>
                        {preview && (
                            <div className="text-end">
                                <div className="small text-muted">{t('fa_toCharge')}</div>
                                <div className="fxa-run-total">{money(preview.total, false)}</div>
                                <ActionButton action="create" className="mt-2" onClick={() => void post()} disabled={!preview.can_run || posting}>
                                    {posting ? <Spinner size="sm" className="me-2" /> : <Play size={14} className="me-1" />}
                                    {t('fa_postRun', {month: preview.month_label ?? ""})}
                                </ActionButton>
                            </div>
                        )}
                    </div>

                    {error ? <ConditionalError error={error} /> : !preview ? <div className="loader-pendulums my-5" /> : (
                        <>
                            {preview.reason && <Alert variant={preview.lines.length ? "warning" : "light"} className="small">{preview.reason}</Alert>}
                            {preview.lines.length > 0 && (
                                <div className="card card-border mb-4">
                                    <div className="table-responsive">
                                        <Table size="sm" className="mb-0 fxa-table">
                                            <thead>
                                                <tr><th>{t('fa_asset')}</th><th>{t('fa_class')}</th><th>{t('fa_months')}</th>
                                                    <th className="text-end">{t('fa_accumulatedBefore')}</th><th className="text-end">{t('fa_depreciation')}</th>
                                                    <th className="text-end">{t('fa_bookValueAfter')}</th></tr>
                                            </thead>
                                            <tbody>
                                                {preview.lines.map(l => (
                                                    <tr key={l.asset_id}>
                                                        <td><Link to={assetPath(l.asset_id)} className="text-reset"><span className="fw-semibold">{l.code}</span> {l.name}</Link></td>
                                                        <td className="small">{l.class_name}</td>
                                                        <td className="small">
                                                            {l.months > 1 ? <>{monthLabel(l.from)} – {monthLabel(l.to)} <Badge bg="light" className="badge-soft-warning ms-1">{t('fa_catchUp', {count: l.months})}</Badge></> : monthLabel(l.from)}
                                                        </td>
                                                        <td className="text-end">{money(l.accumulated_before, false)}</td>
                                                        <td className="text-end fw-semibold">{money(l.amount, false)}</td>
                                                        <td className="text-end">{money(l.book_after, false)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                            <tfoot>
                                                <tr className="fw-semibold"><td colSpan={4}>{t('total')}</td><td className="text-end">{money(preview.total, false)}</td><td /></tr>
                                            </tfoot>
                                        </Table>
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    <h6 className="mb-2">{t('fa_postedRuns')}</h6>
                    <div className="card card-border">
                        <div className="table-responsive">
                            <Table size="sm" hover className="mb-0 fxa-table">
                                <thead><tr><th>{t('fa_month')}</th><th>{t('referenceNo')}</th><th>{t('date')}</th><th>{t('fa_assets')}</th>
                                    <th className="text-end">{t('amount')}</th><th>{t('status')}</th></tr></thead>
                                <tbody>
                                    {(runs.data?.data ?? []).map(r => (
                                        <tr key={r.id} className={r.status === "voided" ? "gl-row-voided" : undefined}>
                                            <td className="fw-semibold">{monthLabel(r.period)}</td>
                                            <td><DocRef type="asset_depreciation" id={r.id} reference={r.reference_no} /></td>
                                            <td>{formatDate(r.trans_date)}</td>
                                            <td className="small text-muted">{r.asset_count}</td>
                                            <td className="text-end">{money(r.amount, false)}</td>
                                            <td>
                                                <PostedBadge status={r.status} />
                                                <Link to={`/assets/documents/${r.id}`} className="small ms-2">{t('fa_open')}</Link>
                                            </td>
                                        </tr>
                                    ))}
                                    {runs.data && runs.data.data.length === 0 && (
                                        <tr><td colSpan={6} className="text-center text-muted py-4"><CheckCircle size={16} className="me-1" />{t('fa_noRunsYet')}</td></tr>
                                    )}
                                </tbody>
                            </Table>
                        </div>
                    </div>
                </div>
            </SimpleBar>
        </div>
    );
}
