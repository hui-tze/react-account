import {useCallback, useMemo, useRef, useState} from "react";
import {Alert, Button, Col, Form, Row, Table} from "react-bootstrap";
import {Plus, Trash2, XCircle} from "react-feather";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {Controller, useFieldArray, useWatch} from "react-hook-form";
import Select from "react-select";
import Swal from "sweetalert2";
import {ActionButton, Link} from "@/components/Access/Guarded";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {SelectField, SelectOption, TextField} from "@/components/FormField/FormFields";
import {useNotification} from "@/hooks/notification";
import {useRequestForm} from "@/hooks/use-request-handler";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDate} from "@/utils/display-format";
import {reactSelectCustomStyles} from "@/utils/ReactSelect";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {DocCard, DocTotal, FactsGrid} from "@/views/Sales/shared/DocCard";
import {SearchBox} from "@/views/Sales/shared/SearchBox";
import SettingsListPage from "@/views/Settings/shared/SettingsListPage";
import {GlEntriesButton} from "@/views/GeneralLedger/shared/GlEntriesButton";
import SettingsFormPage, {FormSectionTitle} from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors} from "@/views/Inventory/shared/document";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {money, today} from "@/views/GeneralLedger/shared/report-ui";
import {DimensionFields, DimensionTagsText} from "@/views/Dimensions/shared/DimensionFields";
import {type AssetDocumentRow, type AssetDocumentType, type DisposalRequest, fixedAssetApi, type TransferRequest} from "@/apis/requests/fixed-asset-api";
import {ASSET_REGISTER_PATH, assetDocumentPathOf, assetPath, DEPRECIATION_PATH, DISPOSALS_PATH, TRANSFERS_PATH} from "../assets-menu";
import {AssetDocBadge, monthLabel, PostedBadge} from "../fa-ui";

/** Assets still in use, as select options ("FA-0001 · Toyota Hilux"). */
function useAssetOptions() {
    const {data} = fixedAssetApi.useAssets(new URLSearchParams({page: "1", per_page: "200", state: "in_use"}));
    const {data: depreciated} = fixedAssetApi.useAssets(new URLSearchParams({page: "1", per_page: "200", state: "fully_depreciated"}));
    return useMemo(() => {
        const rows = [...(data?.data ?? []), ...(depreciated?.data ?? [])];
        return {
            rows,
            options: rows.map(a => ({value: a.id, label: `${a.code} · ${a.name}`})),
            byId: new Map(rows.map(a => [a.id, a])),
        };
    }, [data, depreciated]);
}

// ---------------------------------------------------------------- lists

function DocumentList({type, path}: {type: AssetDocumentType, path: string}) {
    const {t} = useSmartTranslation();
    const [filters, setFilters] = useState({q: "", date_from: "", date_to: ""});
    const set = (key: keyof typeof filters) => (value: string) => setFilters(f => ({...f, [key]: value}));
    const useFetcher = useCallback((params: URLSearchParams) => {
        const query = new URLSearchParams(params);
        Object.entries(filters).forEach(([k, v]) => v && query.set(k, v));
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return fixedAssetApi.useDocuments(type, query);
    }, [filters, type]);

    return (
        <SettingsListPage<AssetDocumentRow>
            useFetcher={useFetcher}
            editPath={(row) => assetDocumentPathOf(row.id)}
            rowClassName={(row) => row.status === "voided" ? "gl-row-voided" : undefined}
            toolbar={(
                <Row className="filter-bar">
                    <Col md={4}><SearchBox value={filters.q} onChange={set("q")} placeholder={t('fa_searchDocuments')} /></Col>
                    <Col md="auto" className="d-flex align-items-center gap-2">
                        <Form.Control type="date" value={filters.date_from} onChange={(e) => set("date_from")(e.target.value)} aria-label={t('dateFrom')} />
                        <span className="text-muted">–</span>
                        <Form.Control type="date" value={filters.date_to} onChange={(e) => set("date_to")(e.target.value)} aria-label={t('dateTo')} />
                    </Col>
                </Row>
            )}
            columns={[
                {accessor: "trans_date", title: t('date'), width: 110, render: (row) => formatDate(row.trans_date)},
                {accessor: "reference_no", title: t('referenceNo'), render: (row) => <DocRef type={row.trans_type} id={row.id} reference={row.reference_no} />},
                {accessor: "assets", title: t('fa_assets'), render: (row) => (
                    <>
                        <span className="small">{row.assets}</span>
                        {row.asset_count > 3 && <span className="small text-muted"> +{row.asset_count - 3}</span>}
                        {row.memo && <div className="small text-muted text-truncate" style={{maxWidth: 320}}>{row.memo}</div>}
                    </>
                )},
                ...(type === "asset_disposal" ? [{accessor: "amount", title: t('fa_proceeds'), tdClasses: "text-end", render: (row: AssetDocumentRow) => money(row.amount, false)}] : []),
                {accessor: "status", title: t('status'), render: (row) => <PostedBadge status={row.status} />},
                {accessor: undefined, title: "", tdClasses: "text-end", render: (row) => <GlEntriesButton type={row.trans_type} id={row.id} />},
            ]}
        />
    );
}

export const DisposalList = () => <DocumentList type="asset_disposal" path={DISPOSALS_PATH} />;
export const TransferList = () => <DocumentList type="asset_transfer" path={TRANSFERS_PATH} />;

// ---------------------------------------------------------------- disposal

/** Sell (proceeds into a bank account) or write off an asset; shows the gain or loss before posting. */
export function DisposeAsset() {
    const {t} = useSmartTranslation();
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const assets = useAssetOptions();
    const {data: options} = fixedAssetApi.useOptions();
    const createdId = useRef<number | null>(null);
    const {control, setError, setValue, submitting, handleSubmitRequest} = useRequestForm<DisposalRequest & {kind: "sale" | "write_off"}>({
        formOptions: {defaultValues: {kind: "sale", asset_id: Number(search.get("asset")) || null, trans_date: today(), amount: null, bank_account_id: null,
            reference_no: "", memo: "", dimensions: []}},
    });
    const [assetId, kind, amount] = useWatch({control, name: ["asset_id", "kind", "amount"]});
    const asset = assetId ? assets.byId.get(Number(assetId)) : undefined;
    const proceeds = kind === "sale" ? Number(amount) || 0 : 0;
    const gain = asset ? proceeds - asset.book_value : 0;
    const bankOptions = (options?.bank_accounts ?? []).map(b => ({value: b.id, label: `${b.name}${b.number ? ` · ${b.number}` : ""}`}));

    const submit = async (v: DisposalRequest & {kind: string}) => {
        try {
            const doc = await fixedAssetApi.dispose({
                asset_id: v.asset_id, trans_date: v.trans_date, reference_no: blankToNull(v.reference_no ?? ""), memo: blankToNull(v.memo ?? ""),
                amount: v.kind === "sale" ? v.amount : 0, bank_account_id: v.kind === "sale" ? v.bank_account_id : null, dimensions: v.dimensions,
            });
            createdId.current = doc.id;
        } catch (e) {
            applyServerErrors(e, setError, ["asset_id", "trans_date", "amount", "bank_account_id", "reference_no", "dimensions"]);
            throw e;
        }
    };

    return (
        <SettingsFormPage
            onSubmit={handleSubmitRequest({request: submit, onSuccess: async () => navigate(assetDocumentPathOf(createdId.current!))})}
            submitting={submitting}
            isEditing={false}
            backTo={asset ? assetPath(asset.id) : DISPOSALS_PATH}
            submitLabel={t('fa_postDisposal')}
            stickyActions
            actionsSummary={asset && <DocTotal label={gain < 0 ? t('fa_loss') : t('fa_gain')} amount={Math.abs(gain)} />}
        >
            <FormSectionTitle title={t('fa_disposeTitle')} hint={t('fa_disposeHint')} />
            <Row className="gx-3">
                <Col md={6}><SelectField control={control} name="asset_id" label={t('fa_asset')} options={assets.options} numeric required /></Col>
                <Col md={3}><TextField control={control} name="trans_date" label={t('date')} type="date" required /></Col>
                <Col md={3}><TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={100} placeholder={t('autoGenerated')} /></Col>
                <Col md={12} className="mb-3">
                    <Form.Check inline type="radio" id="kind-sale" label={t('fa_sold')} checked={kind === "sale"} onChange={() => setValue("kind", "sale")} />
                    <Form.Check inline type="radio" id="kind-wo" label={t('fa_writtenOff')} checked={kind === "write_off"} onChange={() => setValue("kind", "write_off")} />
                </Col>
                {kind === "sale" && (
                    <>
                        <Col md={3}><TextField control={control} name="amount" label={t('fa_proceeds')} type="number" numeric min={0} step="0.01" required /></Col>
                        <Col md={6}><SelectField control={control} name="bank_account_id" label={t('fa_receivedInto')} options={bankOptions} numeric required hint={t('fa_homeCurrencyBanks')} /></Col>
                    </>
                )}
                <Col md={12}><TextField control={control} name="memo" label={t('memo')} maxLength={2000} /></Col>
            </Row>
            <DimensionFields control={control} />

            {asset && (
                <DocCard title={t('fa_effect')} className="mt-2">
                    <div className="fxa-effect">
                        <div><span>{t('fa_cost')}</span><strong>{money(asset.cost, false)}</strong></div>
                        <div><span>{t('fa_accumulated')}</span><strong>− {money(asset.accumulated, false)}</strong></div>
                        <div><span>{t('fa_bookValue')}</span><strong>{money(asset.book_value, false)}</strong></div>
                        <div><span>{t('fa_proceeds')}</span><strong>{money(proceeds, false)}</strong></div>
                        <div className={gain < 0 ? "is-loss" : "is-gain"}><span>{gain < 0 ? t('fa_loss') : t('fa_gain')}</span><strong>{money(Math.abs(gain), false)}</strong></div>
                    </div>
                    {asset.last_depreciated && (
                        <div className="small text-muted mt-2">
                            {t('fa_depreciatedTo', {month: monthLabel(asset.last_depreciated)})} <Link to={DEPRECIATION_PATH}>{t('menu_Depreciation')}</Link>
                        </div>
                    )}
                </DocCard>
            )}
        </SettingsFormPage>
    );
}

// ---------------------------------------------------------------- transfer

type TransferValues = Omit<TransferRequest, "lines"> & {lines: {asset_id: number | null, to_location_id: number | null, to_custodian: string}[]};

/** Move assets to another location and / or custodian (no ledger posting). */
export function TransferAssets() {
    const {t} = useSmartTranslation();
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const assets = useAssetOptions();
    const {data: options} = fixedAssetApi.useOptions();
    const createdId = useRef<number | null>(null);
    const first = Number(search.get("asset")) || null;
    const {control, setError, setValue, submitting, handleSubmitRequest} = useRequestForm<TransferValues>({
        formOptions: {defaultValues: {trans_date: today(), reference_no: "", memo: "", lines: [{asset_id: first, to_location_id: null, to_custodian: ""}]}},
    });
    const {fields, append, remove} = useFieldArray({control, name: "lines", keyName: "fieldKey"});
    const lines = useWatch({control, name: "lines"});
    const locationOptions: SelectOption[] = (options?.locations ?? []).map(l => ({value: l.id, label: l.name}));

    const submit = async (v: TransferValues) => {
        try {
            const doc = await fixedAssetApi.transfer({
                trans_date: v.trans_date, reference_no: blankToNull(v.reference_no ?? ""), memo: blankToNull(v.memo ?? ""),
                lines: v.lines.filter(l => l.asset_id).map(l => ({asset_id: l.asset_id, to_location_id: l.to_location_id, to_custodian: blankToNull(l.to_custodian)})),
            });
            createdId.current = doc.id;
        } catch (e) {
            applyServerErrors(e, setError, ["trans_date", "reference_no", "lines"]);
            throw e;
        }
    };

    return (
        <SettingsFormPage
            onSubmit={handleSubmitRequest({request: submit, onSuccess: async () => navigate(assetDocumentPathOf(createdId.current!))})}
            submitting={submitting}
            isEditing={false}
            backTo={TRANSFERS_PATH}
            submitLabel={t('fa_postTransfer')}
            stickyActions
        >
            <FormSectionTitle title={t('fa_transferTitle')} hint={t('fa_transferHint')} />
            <Row className="gx-3">
                <Col md={3}><TextField control={control} name="trans_date" label={t('date')} type="date" required /></Col>
                <Col md={3}><TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={100} placeholder={t('autoGenerated')} /></Col>
                <Col md={6}><TextField control={control} name="memo" label={t('memo')} maxLength={2000} /></Col>
            </Row>
            <DocCard title={t('fa_assets')} className="mt-2">
                <div className="table-responsive">
                    <Table className="mb-0 sales-lines">
                        <thead className="table-light">
                            <tr><th style={{minWidth: 260}}>{t('fa_asset')}</th><th>{t('fa_now')}</th><th style={{minWidth: 200}}>{t('fa_moveTo')}</th>
                                <th style={{minWidth: 180}}>{t('fa_custodian')}</th><th style={{width: 48}} /></tr>
                        </thead>
                        <tbody>
                            {fields.map((field, index) => {
                                const current = lines?.[index]?.asset_id ? assets.byId.get(Number(lines[index].asset_id)) : undefined;
                                return (
                                    <tr key={field.fieldKey}>
                                        <td>
                                            <Controller control={control} name={`lines.${index}.asset_id`} render={({field: f, fieldState}) => (
                                                <>
                                                    <Select<SelectOption, false> options={assets.options} value={assets.options.find(o => o.value === f.value) ?? null}
                                                        onChange={(o) => {
                                                            f.onChange(o ? Number(o.value) : null);
                                                            const a = o ? assets.byId.get(Number(o.value)) : undefined;
                                                            setValue(`lines.${index}.to_custodian`, a?.custodian ?? "");
                                                        }}
                                                        placeholder={t('pleaseSelect')} styles={reactSelectCustomStyles as never} menuPortalTarget={document.body} />
                                                    {fieldState.error?.message && <div className="invalid-feedback d-block">{fieldState.error.message}</div>}
                                                </>
                                            )} />
                                        </td>
                                        <td className="small text-muted">{current ? <>{current.location_name ?? "-"}{current.custodian ? ` · ${current.custodian}` : ""}</> : ""}</td>
                                        <td>
                                            <Controller control={control} name={`lines.${index}.to_location_id`} render={({field: f, fieldState}) => (
                                                <>
                                                    <Select<SelectOption, false> options={locationOptions} value={locationOptions.find(o => o.value === f.value) ?? null} isClearable
                                                        onChange={(o) => f.onChange(o ? Number(o.value) : null)} placeholder={t('pleaseSelect')}
                                                        styles={reactSelectCustomStyles as never} menuPortalTarget={document.body} />
                                                    {fieldState.error?.message && <div className="invalid-feedback d-block">{fieldState.error.message}</div>}
                                                </>
                                            )} />
                                        </td>
                                        <td>
                                            <Controller control={control} name={`lines.${index}.to_custodian`}
                                                render={({field: f}) => <Form.Control value={f.value ?? ""} onChange={f.onChange} maxLength={191} />} />
                                        </td>
                                        <td className="text-end">
                                            <Button variant="flush-danger" size="sm" className="btn-icon btn-rounded" disabled={fields.length <= 1} onClick={() => remove(index)}
                                                title={t('delete')}><Trash2 size={16} /></Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Table>
                </div>
                <Button variant="link" size="sm" className="p-0 mt-2" onClick={() => append({asset_id: null, to_location_id: null, to_custodian: ""})}>
                    <Plus size={14} className="me-1" />{t('fa_addAsset')}
                </Button>
            </DocCard>
        </SettingsFormPage>
    );
}

// ---------------------------------------------------------------- one document

/** Any fixed-asset document, with its lines and a Void button. */
export function AssetDocumentView() {
    const {t} = useSmartTranslation();
    const notify = useNotification();
    const {id} = useParams<{id: string}>();
    const {data: doc, error, mutate} = fixedAssetApi.useDocument(id);

    if (error) {
        return <div className="app-body"><div className="container-fluid py-3"><ConditionalError error={error} /></div></div>;
    }
    if (!doc) {
        return <div className="app-body"><div className="loader-pendulums mt-10" /></div>;
    }

    const voidDoc = async () => {
        const {value: reason, isConfirmed} = await Swal.fire({
            title: t('fa_voidTitle'), text: t('fa_voidText', {ref: doc.reference_no}), input: "text", inputPlaceholder: t('reason'),
            icon: "warning", showCancelButton: true, confirmButtonColor: "#b00020", confirmButtonText: t('void'), cancelButtonText: t('close'),
        });
        if (!isConfirmed) {
            return;
        }
        try {
            await fixedAssetApi.void(doc.id, reason?.trim() || null);
            notify.success(t('fa_voided'));
            await mutate();
        } catch (err) {
            notify.error(err);
        }
    };

    const type = doc.trans_type;
    const back = type === "asset_depreciation" ? DEPRECIATION_PATH : type === "asset_disposal" ? DISPOSALS_PATH : type === "asset_transfer" ? TRANSFERS_PATH : ASSET_REGISTER_PATH;

    return (
        <div className="app-body">
            <div className="container-fluid py-3">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                    <AssetDocBadge type={type} />
                    <PostedBadge status={doc.status} />
                    {doc.void_reason && <span className="small text-muted">{t('voidReason')}: {doc.void_reason}</span>}
                    <div className="ms-auto d-flex gap-2">
                        <Link to={back} className="btn btn-sm btn-outline-secondary">{t('back')}</Link>
                        {doc.status !== "voided" && (
                            <ActionButton variant="outline-danger" size="sm" onClick={voidDoc} disabled={!doc.can_void} title={doc.void_blocker ?? undefined}>
                                <XCircle size={14} className="me-1" />{t('void')}
                            </ActionButton>
                        )}
                    </div>
                </div>
                {doc.status !== "voided" && doc.void_blocker && <Alert variant="light" className="small py-2">{doc.void_blocker}</Alert>}

                <DocCard title={doc.reference_no} className="mb-3">
                    <FactsGrid facts={[
                        {label: t('date'), value: formatDate(doc.trans_date)},
                        {label: t('fa_month'), value: doc.period ? monthLabel(doc.period) : null},
                        {label: t('fa_howAcquired'), value: type === "asset_acquisition" && doc.source ? t(`fa_source_${doc.source}`) : null},
                        {label: t('fa_fromBill'), value: doc.source_document ? <DocRef type={doc.source_document.type} id={doc.source_document.id} reference={doc.source_document.reference_no} /> : null},
                        {label: t('bankAccount'), value: doc.bank_account_name},
                        {label: t('account'), value: doc.account_label},
                        {label: type === "asset_disposal" ? t('fa_proceeds') : t('amount'), value: type === "asset_transfer" ? null : money(doc.amount, false)},
                        {label: t('memo'), value: doc.memo},
                        {label: t('dimensions'), value: doc.dimensions?.length ? <DimensionTagsText tags={doc.dimensions} /> : null},
                    ]} />
                </DocCard>

                <DocCard title={t('fa_assets')} flush>
                    <div className="table-responsive">
                        <Table size="sm" className="mb-0 fxa-table">
                            <thead>
                                <tr>
                                    <th>{t('fa_asset')}</th>
                                    {type === "asset_depreciation" && <><th>{t('fa_months')}</th><th className="text-end">{t('fa_accumulatedBefore')}</th><th className="text-end">{t('fa_depreciation')}</th></>}
                                    {type === "asset_acquisition" && <th className="text-end">{t('fa_cost')}</th>}
                                    {type === "asset_disposal" && <><th className="text-end">{t('fa_bookValue')}</th><th className="text-end">{t('fa_proceeds')}</th><th className="text-end">{t('fa_gainLoss')}</th></>}
                                    {type === "asset_transfer" && <><th>{t('fa_from')}</th><th>{t('fa_moveTo')}</th></>}
                                </tr>
                            </thead>
                            <tbody>
                                {doc.lines.map(l => (
                                    <tr key={l.asset_id}>
                                        <td><Link to={assetPath(l.asset_id)} className="text-reset"><span className="fw-semibold">{l.code}</span> {l.name}</Link>
                                            {l.class_name && <div className="small text-muted">{l.class_name}</div>}</td>
                                        {type === "asset_depreciation" && <><td className="small">{l.months}</td><td className="text-end">{money(l.accumulated_before, false)}</td>
                                            <td className="text-end fw-semibold">{money(l.amount, false)}</td></>}
                                        {type === "asset_acquisition" && <td className="text-end">{money(l.amount, false)}</td>}
                                        {type === "asset_disposal" && <><td className="text-end">{money(l.book_value, false)}</td><td className="text-end">{money(l.amount, false)}</td>
                                            <td className={`text-end ${(l.gain_loss ?? 0) < 0 ? "text-danger" : "text-success"}`}>{money(l.gain_loss, false)}</td></>}
                                        {type === "asset_transfer" && <><td className="small">{l.from_location ?? "-"}{l.from_custodian ? ` · ${l.from_custodian}` : ""}</td>
                                            <td className="small">{l.to_location ?? "-"}{l.to_custodian ? ` · ${l.to_custodian}` : ""}</td></>}
                                    </tr>
                                ))}
                            </tbody>
                            {type === "asset_depreciation" && (
                                <tfoot><tr className="fw-semibold"><td colSpan={3}>{t('total')}</td><td className="text-end">{money(doc.amount, false)}</td></tr></tfoot>
                            )}
                        </Table>
                    </div>
                </DocCard>
            </div>
        </div>
    );
}
