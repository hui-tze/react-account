import {useRef} from "react";
import {ActionButton, Link} from "@/components/Access/Guarded";
import {DocRef} from "@/views/Documents/DocumentPreview";
import {CreditCard, XCircle} from "react-feather";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {CustomerTransDocument} from "@/apis/models/sales-document";
import {debitNoteApi, DebitNoteRequest, invoiceApi} from "@/apis/requests/sales-billing-api";
import {ConditionalError} from "@/components/Display/ErrorBoundary";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {formatDecimal} from "@/views/Inventory/shared/options";
import {useSmartTranslation} from "@/hooks/use-translation";
import {DEBIT_NOTES_PATH, INVOICES_PATH, PAYMENTS_PATH} from "../sales-menu";
import {DocumentBanner} from "../shared/DocumentBanner";
import {useEinvoiceVoidCheck} from "@/views/Einvoice/shared/einvoice-ui";
import {DocumentSummary} from "../shared/DocumentSummary";
import {SalesListPage} from "../shared/SalesListPage";
import {SalesStateBadge} from "../shared/SalesStateBadge";
import {DebitNoteForm} from "./DebitNoteForm";

const Loading = () => <div className="loader-pendulums mt-10" />;

export function DebitNotes() {
    const {t} = useSmartTranslation();

    return (
        <SalesListPage<CustomerTransDocument>
            useGetAll={debitNoteApi.useGetAll}
            editPath={(row) => `${DEBIT_NOTES_PATH}/${row.id}`}
            states={["unpaid", "partially_paid", "overdue", "paid", "voided"]}
            searchPlaceholder={t('searchSalesDocuments')}
            columns={[
                {accessor: "trans_date", title: t('date')},
                {accessor: "reference_no", title: t('referenceNo'), render: (row) => <DocRef type={row.trans_type} id={row.id} reference={row.reference_no} />},
                {accessor: "source_trans_id", title: t('invoice'), render: (row) => row.source_transaction?.reference_no ?? "-"},
                {accessor: "customer_id", title: t('customer'), render: (row) => row.customer?.name ?? "-"},
                {accessor: "due_date", title: t('dueDate')},
                {accessor: "grand_total", title: t('total'), tdClasses: "text-end", render: (row) => <span>{formatDecimal(row.grand_total)} <span className="text-muted small">{row.currency?.code}</span></span>},
                {accessor: "balance", title: t('owed'), tdClasses: "text-end", render: (row) => formatDecimal(row.balance ?? 0)},
                {accessor: "state", title: t('status'), render: (row) => <SalesStateBadge state={row.state} />},
            ]}
        />
    );
}

/** /sales/debit-notes/create — on its own; ?from_invoice=ID adds to that invoice. */
export function CreateDebitNote() {
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const createdId = useRef<number>();
    const invoiceId = search.get("from_invoice");
    const {data: invoice, error} = invoiceApi.useGetOne(invoiceId, {revalidateOnFocus: false});

    const onSubmit = async (data: DebitNoteRequest) => {
        createdId.current = (await debitNoteApi.add(data)).id;
    };
    const onSuccess = async () => navigate(`${DEBIT_NOTES_PATH}/${createdId.current}`);

    if (invoiceId && error) {
        return <ConditionalError error={error} />;
    }
    if (invoiceId && !invoice) {
        return <Loading />;
    }

    return <DebitNoteForm invoice={invoice} backTo={invoice ? `${INVOICES_PATH}/${invoice.id}` : DEBIT_NOTES_PATH} onSubmit={onSubmit} onSuccess={onSuccess} />;
}

export function ViewDebitNote() {
    const {t} = useSmartTranslation();
    const {id = ""} = useParams();
    const {confirmAndExecute} = useConfirmAction();
    const notify = useNotification();
    const {data: note, mutate, error} = debitNoteApi.useGetOne(id, {revalidateOnFocus: false});
    const einvoice = useEinvoiceVoidCheck("customer_debit_note", id);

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
            currencyCode={note.currency?.code}
            showLines
            facts={[
                {label: t('referenceNo'), value: note.reference_no},
                {label: t('debitNoteDate'), value: note.trans_date},
                {label: t('dueDate'), value: note.due_date},
                {label: t('customer'), value: note.customer?.name},
                {label: t('customerRef'), value: note.customer_ref},
                {label: t('reasonForDebit'), value: note.remarks},
            ]}
            banner={(
                <DocumentBanner
                    state={note.state}
                    progress={live ? t('balanceOf', {balance: formatDecimal(note.balance ?? 0), code: note.currency?.code ?? ""}) : undefined}
                    source={note.source_transaction ? {type: "sales_invoice", id: note.source_transaction.id, reference_no: note.source_transaction.reference_no} : null}
                    related={note.related}
                    einvoice={{transType: "customer_debit_note", transId: note.id, live}}
                    actions={live ? (
                        <>
                            {owing && (
                                <Link to={`${PAYMENTS_PATH}/create?debit_note=${note.id}`} className="btn btn-primary btn-sm">
                                    <CreditCard size={14} className="me-1" />{t('receivePayment')}
                                </Link>
                            )}
                            {Number(note.allocated_total) === 0 && (
                                <ActionButton variant="outline-danger" size="sm" onClick={() => einvoice.guard(() => confirmAndExecute(async () => {
                                    try {
                                        await debitNoteApi.void(note.id, null);
                                        notify.success(t('debitNoteVoided'));
                                        await mutate();
                                        await einvoice.refresh();
                                    } catch (err) {
                                        notify.error(err);
                                    }
                                }, {text: einvoice.confirmText(t('voidDebitNoteText', {ref: note.reference_no}))}))}>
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
