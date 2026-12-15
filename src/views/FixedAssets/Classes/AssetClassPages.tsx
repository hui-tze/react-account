import {useMemo, useRef} from "react";
import {Badge, Col, Row, Table} from "react-bootstrap";
import {useNavigate, useParams} from "react-router-dom";
import SimpleBar from "simplebar-react";
import {useWatch} from "react-hook-form";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {SelectField, SelectOption, StatusField, TextAreaField, TextField} from "@/components/FormField/FormFields";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {useRequestForm} from "@/hooks/use-request-handler";
import {useSmartTranslation} from "@/hooks/use-translation";
import {useGetAllAccount} from "@/apis/requests/account-api";
import SettingsFormPage, {FormSectionTitle} from "@/views/Settings/shared/SettingsFormPage";
import {applyServerErrors} from "@/views/Inventory/shared/document";
import {type AssetClass, type AssetClassRequest, fixedAssetApi} from "@/apis/requests/fixed-asset-api";
import {ASSET_CLASSES_PATH} from "../assets-menu";
import {METHODS, useMethodText} from "../fa-ui";

/** Asset classes: how each group of assets depreciates and the accounts it posts to. */
export function AssetClassList() {
    const {t} = useSmartTranslation();
    const navigate = useNavigate();
    const {data, error} = fixedAssetApi.useClasses();
    const methodText = useMethodText();

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid py-3">
                    {error ? <ConditionalError error={error} /> : !data ? <div className="loader-pendulums my-5" /> : data.length === 0 ? (
                        <div className="text-center text-muted py-5">{t('fa_noClasses')}</div>
                    ) : (
                        <div className="card card-border">
                            <div className="table-responsive">
                                <Table hover className="mb-0 fxa-table">
                                    <thead><tr><th>{t('fa_class')}</th><th>{t('fa_method')}</th><th>{t('fa_costAccount')}</th><th>{t('fa_expenseAccount')}</th>
                                        <th className="text-end">{t('fa_assets')}</th><th>{t('status')}</th></tr></thead>
                                    <tbody>
                                        {data.map(c => (
                                            <tr key={c.id} onClick={() => navigate(`${ASSET_CLASSES_PATH}/${c.id}`)} style={{cursor: "pointer"}}>
                                                <td><span className="fw-semibold">{c.code}</span> · {c.name}</td>
                                                <td className="small">{methodText(c.depreciation_method, c.useful_life_months, c.depreciation_rate)}
                                                    {c.residual_percent > 0 && <span className="text-muted">, {t('fa_residualPct', {percent: c.residual_percent})}</span>}</td>
                                                <td className="small text-muted">{c.asset_account_label}</td>
                                                <td className="small text-muted">{c.depreciation_expense_account_label}</td>
                                                <td className="text-end">{c.asset_count ?? 0}</td>
                                                <td>{c.status === "active" ? <Badge bg="light" className="badge-soft-success">{t('active')}</Badge>
                                                    : <Badge bg="light" className="badge-soft-secondary">{t('inactive')}</Badge>}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>
            </SimpleBar>
        </div>
    );
}

const EMPTY: AssetClassRequest = {
    code: "", name: "", depreciation_method: "straight_line", useful_life_months: 60, depreciation_rate: null, residual_percent: 0, description: "", status: "active",
    asset_account_id: 0, accumulated_depreciation_account_id: 0, depreciation_expense_account_id: 0, disposal_account_id: 0,
};

function ClassForm({existing}: {existing?: AssetClass}) {
    const {t} = useSmartTranslation();
    const navigate = useNavigate();
    const notify = useNotification();
    const {confirmAndExecute} = useConfirmAction();
    const {data: accounts} = useGetAllAccount();
    const saved = useRef<number | null>(null);
    const {control, setError, submitting, handleSubmitRequest} = useRequestForm<AssetClassRequest>({
        formOptions: {defaultValues: existing ? {...EMPTY, ...existing} : EMPTY},
    });
    const method = useWatch({control, name: "depreciation_method"});

    const accountOptions: SelectOption[] = useMemo(() => [...(accounts ?? [])]
        .filter(a => a.status === "active" && a.allow_transaction && !a.is_control_account)
        .sort((a, b) => a.account_code.localeCompare(b.account_code))
        .map(a => ({value: a.id, label: `${a.account_code} - ${a.account_name}`})), [accounts]);

    const submit = async (v: AssetClassRequest) => {
        const body = {...v, description: v.description || null, useful_life_months: v.useful_life_months || null, depreciation_rate: v.depreciation_rate || null};
        try {
            const result = existing ? await fixedAssetApi.editClass(existing.id, body) : await fixedAssetApi.addClass(body);
            saved.current = result.id;
        } catch (e) {
            applyServerErrors(e, setError, Object.keys(EMPTY));
            throw e;
        }
    };

    const remove = existing && !existing.used ? () => confirmAndExecute(async () => {
        await fixedAssetApi.deleteClass(existing.id);
        notify.success(t('fa_classDeleted'));
        navigate(ASSET_CLASSES_PATH);
    }, {text: t('fa_deleteClassConfirm', {name: existing.name})}) : undefined;

    return (
        <SettingsFormPage
            onSubmit={handleSubmitRequest({request: submit, onSuccess: async () => navigate(ASSET_CLASSES_PATH)})}
            submitting={submitting}
            isEditing={!!existing}
            backTo={ASSET_CLASSES_PATH}
            onDelete={remove}
        >
            <FormSectionTitle title={t('fa_class')} />
            <Row className="gx-3">
                <Col md={3}><TextField control={control} name="code" label={t('code')} required maxLength={50} /></Col>
                <Col md={6}><TextField control={control} name="name" label={t('name')} required maxLength={191} /></Col>
                <Col md={3}>{existing && <StatusField control={control} name="status" />}</Col>
                <Col md={12}><TextAreaField control={control} name="description" label={t('description')} rows={2} /></Col>
            </Row>
            <FormSectionTitle title={t('fa_howDepreciates')} hint={t('fa_howDepreciatesHint')} />
            <Row className="gx-3">
                <Col md={4}><SelectField control={control} name="depreciation_method" label={t('fa_method')} required options={METHODS.map(m => ({value: m, label: t(`fa_method_${m}`)}))} /></Col>
                {method === "straight_line" && <Col md={3}><TextField control={control} name="useful_life_months" label={t('fa_usefulLife')} type="number" numeric min={1} required hint={t('fa_months')} /></Col>}
                {method === "declining_balance" && <Col md={3}><TextField control={control} name="depreciation_rate" label={t('fa_ratePerYear')} type="number" numeric min={0} max={100} step="0.01" required /></Col>}
                {method !== "none" && <Col md={3}><TextField control={control} name="residual_percent" label={t('fa_residualPercent')} type="number" numeric min={0} max={99} step="0.01" hint={t('fa_residualPercentHint')} /></Col>}
            </Row>
            <FormSectionTitle title={t('fa_accounts')} hint={t('fa_accountsHint')} />
            <Row className="gx-3">
                <Col md={6}><SelectField control={control} name="asset_account_id" label={t('fa_costAccount')} options={accountOptions} numeric required /></Col>
                <Col md={6}><SelectField control={control} name="accumulated_depreciation_account_id" label={t('fa_accumulatedAccount')} options={accountOptions} numeric required /></Col>
                <Col md={6}><SelectField control={control} name="depreciation_expense_account_id" label={t('fa_expenseAccount')} options={accountOptions} numeric required /></Col>
                <Col md={6}><SelectField control={control} name="disposal_account_id" label={t('fa_disposalAccount')} options={accountOptions} numeric required /></Col>
            </Row>
        </SettingsFormPage>
    );
}

export const CreateAssetClass = () => <ClassForm />;

export function EditAssetClass() {
    const {id} = useParams<{id: string}>();
    const {data, error} = fixedAssetApi.useClass(id);
    if (error) {
        return <ConditionalError error={error} />;
    }
    return data ? <ClassForm existing={data} /> : <div className="loader-pendulums mt-10" />;
}
