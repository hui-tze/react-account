import {useState} from "react";
import {Badge, Button, Col, Row, Table} from "react-bootstrap";
import {LogOut, Repeat} from "react-feather";
import {useParams} from "react-router-dom";
import {PageHeader} from "@/layout/Module/PageHeader";
import SimpleBar from "simplebar-react";
import {Link} from "@/components/Access/Guarded";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDate} from "@/utils/display-format";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {DocCard, FactsGrid} from "@/views/Sales/shared/DocCard";
import {money} from "@/views/GeneralLedger/shared/report-ui";
import {fixedAssetApi} from "@/apis/requests/fixed-asset-api";
import {DISPOSALS_PATH, TRANSFERS_PATH} from "../assets-menu";
import {AssetDocBadge, AssetStateBadge, monthLabel, useMethodText} from "../fa-ui";

/** One asset: its figures, details, depreciation schedule and everything that happened to it. */
export function AssetDetail() {
    const {t} = useSmartTranslation();
    const {id} = useParams<{id: string}>();
    const {data: asset, error} = fixedAssetApi.useAsset(id);
    const methodText = useMethodText();
    const [showAll, setShowAll] = useState(false);

    if (error) {
        return <div className="app-body"><div className="container-fluid py-3"><ConditionalError error={error} /></div></div>;
    }
    if (!asset) {
        return <div className="app-body"><div className="loader-pendulums mt-10" /></div>;
    }

    const active = asset.status === "active";
    const next = asset.schedule.future[0];
    const future = showAll ? asset.schedule.future : asset.schedule.future.slice(0, 12);
    const usedPct = asset.cost > 0 ? Math.min(100, Math.round((asset.accumulated / Math.max(asset.cost - asset.residual_value, 0.01)) * 100)) : 0;

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid py-3 fxa-detail">
                    <PageHeader title={asset.name} actions={active && (
                        <>
                            <Link to={`${TRANSFERS_PATH}/create?asset=${asset.id}`} className="btn btn-sm btn-outline-secondary">
                                <Repeat size={14} className="me-1" />{t('fa_transfer')}
                            </Link>
                            <Link to={`${DISPOSALS_PATH}/create?asset=${asset.id}`} className="btn btn-sm btn-outline-danger">
                                <LogOut size={14} className="me-1" />{t('fa_dispose')}
                            </Link>
                        </>
                    )} />
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <span className="fxa-code">{asset.code}</span>
                        <AssetStateBadge state={asset.state} />
                        <span className="text-muted small">{asset.class_name}{asset.serial_no ? ` · ${t('fa_serialNo')} ${asset.serial_no}` : ""}</span>
                    </div>

                    <div className="fxa-kpis mb-3">
                        <div className="fxa-kpi"><span>{t('fa_cost')}</span><strong>{money(asset.cost, false)}</strong></div>
                        <div className="fxa-kpi"><span>{t('fa_accumulated')}</span><strong>{money(asset.accumulated, false)}</strong>
                            {asset.depreciation_method !== "none" && (
                                <div className="fxa-kpi-bar" title={`${usedPct}%`}><div style={{width: `${usedPct}%`}} /></div>
                            )}
                        </div>
                        <div className="fxa-kpi is-main"><span>{t('fa_bookValue')}</span><strong>{money(asset.book_value, false)}</strong></div>
                        <div className="fxa-kpi">
                            <span>{active && next ? t('fa_nextCharge', {month: monthLabel(next.month)}) : t('fa_depreciation')}</span>
                            <strong>{active && next ? money(next.amount, false) : "-"}</strong>
                            <small>
                                {asset.state === "disposed" ? t('fa_disposedOn', {date: formatDate(asset.disposal_date)})
                                    : asset.depreciation_method === "none" ? t('fa_method_none')
                                        : asset.schedule.ends ? t('fa_fullyDepreciatedBy', {month: monthLabel(asset.schedule.ends)}) : t('fa_state_fully_depreciated')}
                            </small>
                        </div>
                    </div>

                    <Row className="g-3">
                        <Col xl={5}>
                            <DocCard title={t('fa_details')}>
                                <FactsGrid facts={[
                                    {label: t('fa_class'), value: `${asset.class_code} · ${asset.class_name}`},
                                    {label: t('fa_method'), value: methodText(asset.depreciation_method, asset.useful_life_months, asset.depreciation_rate)},
                                    {label: t('fa_startMonth'), value: monthLabel(asset.depreciation_start_date?.slice(0, 7))},
                                    {label: t('fa_residualValue'), value: asset.residual_value ? money(asset.residual_value, false) : null},
                                    {label: t('fa_openingAccumulated'), value: asset.opening_accumulated_depreciation ? money(asset.opening_accumulated_depreciation, false) : null},
                                    {label: t('fa_location'), value: asset.location_name},
                                    {label: t('fa_custodian'), value: asset.custodian},
                                    {label: t('fa_acquired'), value: formatDate(asset.acquisition_date)},
                                    {label: t('supplier'), value: asset.supplier_name},
                                    {label: t('fa_fromBill'), value: asset.source_document
                                        ? <DocRef type={asset.source_document.type} id={asset.source_document.id} reference={asset.source_document.reference_no} /> : null},
                                    {label: t('fa_lastDepreciated'), value: asset.last_depreciated ? monthLabel(asset.last_depreciated) : null},
                                    {label: t('description'), value: asset.description},
                                ]} />
                            </DocCard>
                        </Col>
                        <Col xl={7}>
                            <DocCard title={t('fa_history')} flush>
                                <div className="table-responsive">
                                    <Table size="sm" className="mb-0 fxa-table">
                                        <thead><tr><th>{t('date')}</th><th>{t('fa_document')}</th><th>{t('fa_whatHappened')}</th><th className="text-end">{t('amount')}</th></tr></thead>
                                        <tbody>
                                            {asset.history.map(h => (
                                                <tr key={`${h.id}`} className={h.status === "voided" ? "gl-row-voided" : undefined}>
                                                    <td className="text-nowrap">{formatDate(h.trans_date)}</td>
                                                    <td className="text-nowrap">
                                                        <DocRef type={h.trans_type} id={h.id} reference={h.reference_no} />
                                                        <div><AssetDocBadge type={h.trans_type} /></div>
                                                    </td>
                                                    <td className="small">
                                                        {h.trans_type === "asset_depreciation" && h.months}
                                                        {h.trans_type === "asset_transfer" && <>{h.from_location ?? "-"} → {h.to_location ?? "-"}{h.to_custodian ? ` (${h.to_custodian})` : ""}</>}
                                                        {h.trans_type === "asset_disposal" && (h.gain_loss !== null && (
                                                            <span className={h.gain_loss < 0 ? "text-danger" : "text-success"}>
                                                                {h.gain_loss < 0 ? t('fa_loss') : t('fa_gain')} {money(Math.abs(h.gain_loss), false)}
                                                            </span>
                                                        ))}
                                                        {h.trans_type === "asset_acquisition" && t(`fa_source_${asset.source ?? "manual"}`)}
                                                        {h.status === "voided" && <Badge bg="light" className="badge-soft-danger ms-2">{t('salesState_voided')}</Badge>}
                                                    </td>
                                                    <td className="text-end">{h.trans_type === "asset_transfer" ? "" : money(h.amount, false)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </Table>
                                </div>
                            </DocCard>
                        </Col>
                    </Row>

                    {asset.depreciation_method !== "none" && (
                        <DocCard title={t('fa_schedule')} className="mt-3" flush
                            hint={asset.schedule.ends && active ? t('fa_scheduleEnds', {month: monthLabel(asset.schedule.ends)}) : undefined}>
                            <div className="table-responsive">
                                <Table size="sm" className="mb-0 fxa-table">
                                    <thead>
                                        <tr><th>{t('fa_month')}</th><th className="text-end">{t('fa_depreciation')}</th><th className="text-end">{t('fa_accumulated')}</th>
                                            <th className="text-end">{t('fa_bookValue')}</th><th /></tr>
                                    </thead>
                                    <tbody>
                                        {asset.schedule.past.map((p, i) => (
                                            <tr key={`p${i}`}>
                                                <td>{p.opening ? t('fa_beforeThisSystem') : p.months}</td>
                                                <td className="text-end">{money(p.amount, false)}</td>
                                                <td className="text-end">{money(p.accumulated, false)}</td>
                                                <td className="text-end">{money(p.book_value, false)}</td>
                                                <td className="text-end small">{p.document_id
                                                    ? <DocRef type="asset_depreciation" id={p.document_id} reference={p.reference_no} className="doc-ref-link" />
                                                    : <span className="text-muted">{t('fa_opening')}</span>}</td>
                                            </tr>
                                        ))}
                                        {future.map(f => (
                                            <tr key={f.month} className="fxa-projected">
                                                <td>{monthLabel(f.month)}</td>
                                                <td className="text-end">{money(f.amount, false)}</td>
                                                <td className="text-end">{money(f.accumulated, false)}</td>
                                                <td className="text-end">{money(f.book_value, false)}</td>
                                                <td className="text-end small text-muted">{t('fa_projected')}</td>
                                            </tr>
                                        ))}
                                        {!asset.schedule.past.length && !future.length && (
                                            <tr><td colSpan={5} className="text-center text-muted py-3">{t('fa_nothingToShow')}</td></tr>
                                        )}
                                    </tbody>
                                </Table>
                            </div>
                            {asset.schedule.future.length > 12 && (
                                <div className="text-center py-2">
                                    <Button variant="link" size="sm" onClick={() => setShowAll(v => !v)}>
                                        {showAll ? t('fa_showLess') : t('fa_showAllMonths', {count: asset.schedule.future.length})}
                                    </Button>
                                </div>
                            )}
                        </DocCard>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}
