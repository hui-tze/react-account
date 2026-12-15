import {useEffect, useMemo, useRef, useState} from "react";
import {Alert, Col, Form, Row, Table} from "react-bootstrap";
import {Archive, FileText, ShoppingBag} from "react-feather";
import {Link, useNavigate, useSearchParams} from "react-router-dom";
import {useWatch} from "react-hook-form";
import {SelectField, SelectOption, TextAreaField, TextField} from "@/components/FormField/FormFields";
import {useRequestForm} from "@/hooks/use-request-handler";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useGetAllAccount} from "@/apis/requests/account-api";
import {useGetSupplierOptions} from "@/apis/requests/supplier-api";
import {formatDate} from "@/utils/display-format";
import SettingsFormPage, {FormSectionTitle} from "@/views/Settings/shared/SettingsFormPage";
import {DocCard, DocTotal} from "@/views/Sales/shared/DocCard";
import {SearchBox} from "@/views/Sales/shared/SearchBox";
import {applyServerErrors} from "@/views/Inventory/shared/document";
import {blankToNull} from "@/views/Settings/Organization/Profile/profile-form";
import {money, today} from "@/views/GeneralLedger/shared/report-ui";
import {DimensionFields} from "@/views/Dimensions/shared/DimensionFields";
import {type AcquisitionRequest, type AcquisitionSource, type BillLine, type DepreciationMethod, fixedAssetApi} from "@/apis/requests/fixed-asset-api";
import {ASSET_CLASSES_PATH, ASSET_REGISTER_PATH, assetPath} from "../assets-menu";
import {METHODS} from "../fa-ui";

type Values = Omit<AcquisitionRequest, "dimensions"> & {pay_via: "bank" | "account", dimensions: AcquisitionRequest["dimensions"]};

const SOURCES: {key: AcquisitionSource, icon: typeof ShoppingBag}[] = [
    {key: "manual", icon: ShoppingBag},
    {key: "bill", icon: FileText},
    {key: "opening", icon: Archive},
];

/** Register an asset: bought now, from a supplier bill line, or already owned (opening balance). */
export function NewAsset() {
    const {t} = useSmartTranslation();
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const {data: options} = fixedAssetApi.useOptions();
    const {data: allAccounts} = useGetAllAccount();
    const {data: suppliers} = useGetSupplierOptions();
    const createdId = useRef<number | null>(null);
    const [billQuery, setBillQuery] = useState("");
    const [billLine, setBillLine] = useState<BillLine | null>(null);

    const {control, setError, setValue, submitting, handleSubmitRequest} = useRequestForm<Values>({
        formOptions: {
            defaultValues: {
                source: (search.get("source") as AcquisitionSource) || "manual", pay_via: "bank", trans_date: today(), name: "", code: "", reference_no: "",
                asset_class_id: null, location_id: null, custodian: "", serial_no: "", description: "", supplier_id: null,
                depreciation_start_date: "", cost: null, residual_value: null, depreciation_method: null, useful_life_months: null, depreciation_rate: null,
                opening_accumulated_depreciation: null, account_id: null, bank_account_id: null, source_line_id: null, memo: "", dimensions: [],
            },
        },
    });
    const [source, classId, payVia, method, cost] = useWatch({control, name: ["source", "asset_class_id", "pay_via", "depreciation_method", "cost"]});
    const assetClass = options?.classes.find(c => c.id === Number(classId));
    const billLines = fixedAssetApi.useBillLines(billQuery, source === "bill");

    // a class fills in how its assets depreciate (still changeable per asset)
    useEffect(() => {
        if (assetClass) {
            setValue("depreciation_method", assetClass.depreciation_method);
            setValue("useful_life_months", assetClass.useful_life_months);
            setValue("depreciation_rate", assetClass.depreciation_rate);
        }
    }, [assetClass, setValue]);

    useEffect(() => {
        if (options?.bank_accounts.length === 1) {
            setValue("bank_account_id", options.bank_accounts[0].id);
        }
    }, [options, setValue]);

    const pickLine = (line: BillLine) => {
        setBillLine(line);
        setValue("source_line_id", line.id);
        setValue("trans_date", line.trans_date.slice(0, 10));
        setValue("name", line.description || line.item_code || "");
        setValue("supplier_id", line.supplier_id);
    };

    // ordinary postable accounts (a bank's own account is refused by the server: pick the bank instead)
    const accountOptions: SelectOption[] = useMemo(() => [...(allAccounts ?? [])]
        .filter(a => a.status === "active" && a.allow_transaction && !a.is_control_account)
        .sort((a, b) => a.account_code.localeCompare(b.account_code))
        .map(a => ({value: a.id, label: `${a.account_code} - ${a.account_name}`})), [allAccounts]);

    const classOptions = (options?.classes ?? []).filter(c => c.status === "active").map(c => ({value: c.id, label: `${c.code} · ${c.name}`}));
    const locationOptions = (options?.locations ?? []).map(l => ({value: l.id, label: l.fixed_asset ? l.name : `${l.name} (${t('fa_notAssetLocation')})`}));
    const bankOptions = (options?.bank_accounts ?? []).map(b => ({value: b.id, label: `${b.name}${b.number ? ` · ${b.number}` : ""}`}));
    const supplierOptions = (suppliers ?? []).filter(s => s.status === "active").map(s => ({value: s.id, label: s.name}));
    const amount = source === "bill" ? (billLine?.amount ?? 0) : Number(cost) || 0;
    const residualHint = assetClass && assetClass.residual_percent > 0
        ? t('fa_residualDefault', {percent: assetClass.residual_percent, amount: money(amount * assetClass.residual_percent / 100, false)}) : undefined;

    const submit = async (v: Values) => {
        const body: AcquisitionRequest = {
            ...v,
            code: blankToNull(v.code ?? ""), reference_no: blankToNull(v.reference_no ?? ""), custodian: blankToNull(v.custodian ?? ""),
            serial_no: blankToNull(v.serial_no ?? ""), description: blankToNull(v.description ?? ""), memo: blankToNull(v.memo ?? ""),
            depreciation_start_date: v.depreciation_start_date || null,
            cost: v.source === "bill" ? null : v.cost,
            account_id: v.source === "bill" || (v.source === "manual" && v.pay_via === "bank") ? null : v.account_id,
            bank_account_id: v.source === "manual" && v.pay_via === "bank" ? v.bank_account_id : null,
            source_line_id: v.source === "bill" ? v.source_line_id : null,
            opening_accumulated_depreciation: v.source === "opening" ? v.opening_accumulated_depreciation : null,
        };
        try {
            const saved = await fixedAssetApi.acquire(body);
            createdId.current = saved.id;
        } catch (e) {
            applyServerErrors(e, setError, ["source", "trans_date", "code", "name", "asset_class_id", "location_id", "cost", "residual_value", "useful_life_months",
                "depreciation_rate", "opening_accumulated_depreciation", "account_id", "bank_account_id", "source_line_id", "reference_no", "dimensions"]);
            throw e;
        }
    };

    if (options && options.classes.length === 0) {
        return (
            <div className="app-body"><div className="container-fluid py-4">
                <Alert variant="info">{t('fa_needClassFirst')} <Link to={ASSET_CLASSES_PATH}>{t('fa_setUpClasses')}</Link></Alert>
            </div></div>
        );
    }

    return (
        <SettingsFormPage
            onSubmit={handleSubmitRequest({request: submit, onSuccess: async () => navigate(assetPath(createdId.current!))})}
            submitting={submitting}
            isEditing={false}
            backTo={ASSET_REGISTER_PATH}
            submitLabel={t('fa_registerAsset')}
            stickyActions
            actionsSummary={<DocTotal label={t('fa_cost')} amount={amount} />}
        >
            <FormSectionTitle title={t('fa_howAcquired')} />
            <div className="fxa-source-picker mb-3">
                {SOURCES.map(({key, icon: Icon}) => (
                    <button type="button" key={key} className={source === key ? "is-active" : ""} onClick={() => setValue("source", key)}>
                        <Icon size={18} />
                        <span><strong>{t(`fa_source_${key}`)}</strong><small>{t(`fa_sourceHint_${key}`)}</small></span>
                    </button>
                ))}
            </div>

            {source === "bill" && (
                <DocCard title={t('fa_pickBillLine')} hint={t('fa_pickBillLineHint')} className="mb-3">
                    <div className="mb-2" style={{maxWidth: 360}}><SearchBox value={billQuery} onChange={setBillQuery} placeholder={t('fa_searchBills')} /></div>
                    <div className="table-responsive fxa-bill-lines">
                        <Table size="sm" hover className="mb-0">
                            <thead><tr><th /><th>{t('date')}</th><th>{t('fa_bill')}</th><th>{t('supplier')}</th><th>{t('description')}</th><th>{t('account')}</th><th className="text-end">{t('amount')}</th></tr></thead>
                            <tbody>
                                {(billLines.data ?? []).map(l => (
                                    <tr key={l.id} onClick={() => pickLine(l)} className={billLine?.id === l.id ? "table-active" : undefined} style={{cursor: "pointer"}}>
                                        <td><Form.Check type="radio" readOnly checked={billLine?.id === l.id} aria-label={l.reference_no} /></td>
                                        <td className="text-nowrap">{formatDate(l.trans_date)}</td>
                                        <td className="text-nowrap">{l.reference_no}{l.supplier_invoice_no && <div className="small text-muted">{l.supplier_invoice_no}</div>}</td>
                                        <td>{l.supplier_name}</td>
                                        <td>{l.description ?? l.item_code}</td>
                                        <td className="small text-muted">{l.account}</td>
                                        <td className="text-end">{money(l.amount, false)}</td>
                                    </tr>
                                ))}
                                {billLines.data && billLines.data.length === 0 && (
                                    <tr><td colSpan={7} className="text-center text-muted py-3">{t('fa_noBillLines')}</td></tr>
                                )}
                            </tbody>
                        </Table>
                    </div>
                </DocCard>
            )}

            <FormSectionTitle title={t('fa_theAsset')} />
            <Row className="gx-3">
                <Col md={6}><TextField control={control} name="name" label={t('fa_assetName')} required maxLength={191} /></Col>
                <Col md={3}><SelectField control={control} name="asset_class_id" label={t('fa_class')} options={classOptions} numeric required /></Col>
                <Col md={3}><TextField control={control} name="code" label={t('fa_assetCode')} maxLength={100} placeholder={t('autoGenerated')} /></Col>
                <Col md={3}><TextField control={control} name="serial_no" label={t('fa_serialNo')} maxLength={100} /></Col>
                <Col md={3}><SelectField control={control} name="location_id" label={t('fa_location')} options={locationOptions} numeric placeholder="" /></Col>
                <Col md={3}><TextField control={control} name="custodian" label={t('fa_custodian')} maxLength={191} /></Col>
                <Col md={3}>{source !== "bill" && <SelectField control={control} name="supplier_id" label={t('supplier')} options={supplierOptions} numeric placeholder="" />}</Col>
                <Col md={12}><TextAreaField control={control} name="description" label={t('description')} rows={2} /></Col>
            </Row>

            <FormSectionTitle title={t('fa_costAndDepreciation')} />
            <Row className="gx-3">
                {source !== "bill" && <Col md={3}><TextField control={control} name="cost" label={t('fa_cost')} type="number" numeric min={0} step="0.01" required /></Col>}
                <Col md={3}><TextField control={control} name="trans_date" label={source === "opening" ? t('fa_broughtInOn') : t('fa_acquiredOn')} type="date" required /></Col>
                <Col md={3}><TextField control={control} name="depreciation_start_date" label={t('fa_depreciateFrom')} type="date" hint={t('fa_depreciateFromHint')} /></Col>
                <Col md={3}><TextField control={control} name="residual_value" label={t('fa_residualValue')} type="number" numeric min={0} step="0.01" hint={residualHint} /></Col>
                <Col md={3}>
                    <SelectField control={control} name="depreciation_method" label={t('fa_method')} options={METHODS.map(m => ({value: m, label: t(`fa_method_${m}`)}))} />
                </Col>
                {(method as DepreciationMethod | null) === "straight_line" && (
                    <Col md={3}><TextField control={control} name="useful_life_months" label={t('fa_usefulLife')} type="number" numeric min={1} hint={t('fa_months')} /></Col>
                )}
                {(method as DepreciationMethod | null) === "declining_balance" && (
                    <Col md={3}><TextField control={control} name="depreciation_rate" label={t('fa_ratePerYear')} type="number" numeric min={0} max={100} step="0.01" /></Col>
                )}
                {source === "opening" && (
                    <Col md={3}><TextField control={control} name="opening_accumulated_depreciation" label={t('fa_openingAccumulated')} type="number" numeric min={0} step="0.01"
                        hint={t('fa_openingAccumulatedHint')} /></Col>
                )}
            </Row>

            {source !== "bill" && <FormSectionTitle title={source === "opening" ? t('fa_openingAccount') : t('fa_paidHow')}
                hint={source === "opening" ? t('fa_openingAccountHint') : undefined} />}
            {source === "manual" && (
                <Row className="gx-3">
                    <Col md={12} className="mb-2">
                        <Form.Check inline type="radio" id="pay-bank" label={t('fa_payFromBank')} checked={payVia === "bank"} onChange={() => setValue("pay_via", "bank")} />
                        <Form.Check inline type="radio" id="pay-account" label={t('fa_payThroughAccount')} checked={payVia === "account"} onChange={() => setValue("pay_via", "account")} />
                    </Col>
                    <Col md={6}>
                        {payVia === "bank"
                            ? <SelectField control={control} name="bank_account_id" label={t('bankAccount')} options={bankOptions} numeric required hint={t('fa_homeCurrencyBanks')} />
                            : <SelectField control={control} name="account_id" label={t('account')} options={accountOptions} numeric required hint={t('fa_payThroughAccountHint')} />}
                    </Col>
                </Row>
            )}
            {source === "opening" && (
                <Row className="gx-3"><Col md={6}><SelectField control={control} name="account_id" label={t('account')} options={accountOptions} numeric required /></Col></Row>
            )}
            {source === "bill" && billLine && (
                <Alert variant="light" className="small fxa-note">{t('fa_billPostingNote', {account: billLine.account ?? "-"})}</Alert>
            )}

            <Row className="gx-3">
                <Col md={3}><TextField control={control} name="reference_no" label={t('referenceNo')} maxLength={100} placeholder={t('autoGenerated')} /></Col>
                <Col md={9}><TextField control={control} name="memo" label={t('memo')} maxLength={2000} /></Col>
            </Row>
            <DimensionFields control={control} />
        </SettingsFormPage>
    );
}
