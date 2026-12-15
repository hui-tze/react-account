import {useRef} from "react";
import {ActionButton, Link} from "@/components/Access/Guarded";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {CreditCard, XCircle} from "react-feather";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {SupplierTransDocument} from "@/apis/models/purchase-document";
import {BillKind, billApis, supplierDebitNoteApis, SupplierDebitNoteRequest} from "@/apis/requests/purchase-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {useSmartTranslation} from "@/hooks/use-translation";
import {DocumentBanner} from "@/views/Sales/shared/DocumentBanner";
import {useEinvoiceVoidCheck} from "@/views/Einvoice/shared/einvoice-ui";
import {DocumentSummary} from "@/views/Sales/shared/DocumentSummary";
import {SalesListPage} from "@/views/Sales/shared/SalesListPage";
import {SalesStateBadge} from "@/views/Sales/shared/SalesStateBadge";
import {BILLS_PATH, purchaseDocumentPath, SELF_BILLED_DEBIT_NOTES_PATH, SELF_BILLED_PATH, SUPPLIER_DEBIT_NOTES_PATH, SUPPLIER_PAYMENTS_PATH} from "../purchases-menu";
import {Loading, refreshPurchaseLists, useDocumentAction, useSupplierFilter} from "../shared/page-helpers";
import {SupplierDebitNoteForm} from "./SupplierDebitNoteForm";

const PATHS: Record<BillKind, {list: string, bills: string, type: "supplier_debit_note" | "self_billed_debit_note", billType: string}> = {
    bill: {list: SUPPLIER_DEBIT_NOTES_PATH, bills: BILLS_PATH, type: "supplier_debit_note", billType: "supplier_bill"},
    self_billed: {list: SELF_BILLED_DEBIT_NOTES_PATH, bills: SELF_BILLED_PATH, type: "self_billed_debit_note", billType: "self_billed_invoice"},
};

function DebitNoteList({kind}: {kind: BillKind}) {
    const {t} = useSmartTranslation();

    return (
        <SalesListPage<SupplierTransDocument>
            useGetAll={supplierDebitNoteApis[kind].useGetAll}
            editPath={(row) => `${PATHS[kind].list}/${row.id}`}
            states={["unpaid", "partially_paid", "overdue", "paid", "voided"]}
            searchPlaceholder={t('searchPurchaseDocuments')}
            partyFilter={useSupplierFilter()}
            columns={[
                {accessor: "trans_date", title: t('date')},
                {accessor: "reference_no", title: t('referenceNo'), render: (row) => <DocRef type={row.trans_type} id={row.id} reference={row.reference_no} />},
                ...(kind === "bill" ? [{accessor: "supplier_invoice_no", title: t('supplierDebitNoteNo')}] : []),
                {accessor: "supplier_id", title: t('supplier'), render: (row) => row.supplier?.name ?? "-"},
                {accessor: "source_trans_id", title: t('bill'), render: (row) => row.source_transaction?.reference_no ?? "-"},
                {accessor: "due_date", title: t('dueDate')},
                {accessor: "grand_total", title: t('total'), tdClasses: "text-end", render: (row) => <span>{formatDecimal(row.grand_total)} <span className="text-muted small">{row.currency}</span></span>},
                {accessor: "balance", title: t('owed'), tdClasses: "text-end", render: (row) => row.status === "active" ? formatDecimal(row.balance ?? 0) : "-"},
                {accessor: "state", title: t('status'), render: (row) => <SalesStateBadge state={row.state} />},
            ]}
        />
    );
}

/** New debit note; ?from_bill=ID adds to that bill. */
function CreateDebitNote({kind}: {kind: BillKind}) {
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const createdId = useRef<number>();
    const billId = search.get("from_bill");
    const {data: bill, error} = billApis[kind].useGetOne(billId, {revalidateOnFocus: false});
    const path = PATHS[kind].list;

    const onSubmit = async (data: SupplierDebitNoteRequest) => {
        createdId.current = (await supplierDebitNoteApis[kind].add(data)).id;
        await refreshPurchaseLists();
    };
    const onSuccess = async () => navigate(`${path}/${createdId.current}`);

    if (billId && error) {
        return <ConditionalError error={error} />;
    }
    if (billId && !bill) {
        return <Loading />;
    }

    return <SupplierDebitNoteForm key={billId ?? "plain"} kind={kind} bill={bill} backTo={bill ? `${PATHS[kind].bills}/${bill.id}` : path} onSubmit={onSubmit} onSuccess={onSuccess} />;
}

function ViewDebitNote({kind}: {kind: BillKind}) {
    const {t} = useSmartTranslation();
    const {id = ""} = useParams();
    const api = supplierDebitNoteApis[kind];
    const {data: note, mutate, error} = api.useGetOne(id, {revalidateOnFocus: false});
    const run = useDocumentAction(() => mutate());
    const einvoice = useEinvoiceVoidCheck(kind === "self_billed" ? "self_billed_debit_note" : null, id);

    if (error) {
        return <ConditionalError error={error} />;
    }
    if (!note) {
        return <Loading />;
    }

    const live = note.status === "active";
    const owing = (note.balance ?? 0) > 0;

    return (
        <DocumentSummary
            document={note}
            currencyCode={note.currency}
            pathOf={purchaseDocumentPath}
            party="supplier"
            showLines
            facts={[
                {label: t('referenceNo'), value: note.reference_no},
                ...(kind === "bill" ? [{label: t('supplierDebitNoteNo'), value: note.supplier_invoice_no}] : []),
                {label: t('debitNoteDate'), value: note.trans_date},
                {label: t('dueDate'), value: note.due_date},
                {label: t('supplier'), value: note.supplier?.name},
                {label: t('reasonForDebit'), value: note.remarks},
            ]}
            banner={(
                <DocumentBanner
                    state={note.state}
                    progress={live ? t('stillOwed', {amount: formatDecimal(note.balance ?? 0), code: note.currency}) : undefined}
                    source={note.source_transaction ? {type: PATHS[kind].billType, id: note.source_transaction.id, reference_no: note.source_transaction.reference_no} : null}
                    related={note.related}
                    pathOf={purchaseDocumentPath}
                    einvoice={kind === "self_billed" ? {transType: "self_billed_debit_note", transId: note.id, live} : undefined}
                    actions={live ? (
                        <>
                            {owing && (
                                <Link to={`${SUPPLIER_PAYMENTS_PATH}/create?debit_note=${note.id}&kind=${kind}`} className="btn btn-primary btn-sm">
                                    <CreditCard size={14} className="me-1" />{t('payBill')}
                                </Link>
                            )}
                            {Number(note.allocated_total) === 0 && (
                                <ActionButton variant="outline-danger" size="sm" onClick={() => einvoice.guard(() => run(async () => {
                                    await api.void(note.id, null);
                                    await einvoice.refresh();
                                }, einvoice.confirmText(t('voidDebitNoteText', {ref: note.reference_no})), t('debitNoteVoided')))}>
                                    <XCircle size={14} className="me-1" />{t('void')}
                                </ActionButton>
                            )}
                        </>
                    ) : undefined}
                />
            )}
        />
    );
}

export const SupplierDebitNotes = () => <DebitNoteList kind="bill" />;
export const CreateSupplierDebitNote = () => <CreateDebitNote kind="bill" />;
export const ViewSupplierDebitNote = () => <ViewDebitNote kind="bill" />;
export const SelfBilledDebitNotes = () => <DebitNoteList kind="self_billed" />;
export const CreateSelfBilledDebitNote = () => <CreateDebitNote kind="self_billed" />;
export const ViewSelfBilledDebitNote = () => <ViewDebitNote kind="self_billed" />;
