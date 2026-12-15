import {useState} from "react";
import {Badge, Button, Form, Spinner} from "react-bootstrap";
import {RefreshCw, Trash2} from "react-feather";
import {useAreaNavigate as useNavigate} from "@/utils/setup-area";
import SimpleBar from "simplebar-react";
import {AutoGenerateRemoteTable} from "@/components/@hk-data-table/tables";
import {TableFilters} from "@/apis/table";
import {ExchangeRate} from "@/apis/models/exchange-rate";
import {deleteExchangeRate, fetchAllRates, useGetAllExchangeRate} from "@/apis/requests/exchange-rate-api";
import {useAccess} from "@/providers/access";
import {formatDateTime} from "@/views/Einvoice/shared/einvoice-ui";
import {useConfirmAction} from "@/hooks/use-confirmation-action";
import {useNotification} from "@/hooks/notification";
import {useSmartTranslation} from "@/hooks/use-translation";

const NO_FILTERS: TableFilters = {};

export default function ExchangeRates() {
    const navigate = useNavigate();
    const {t, currentLanguage} = useSmartTranslation();
    const {confirmAndExecute} = useConfirmAction();
    const notify = useNotification();
    const {canModule} = useAccess();
    const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [fetching, setFetching] = useState(false);
    // remounts the table after a fetch so new rows show
    const [version, setVersion] = useState(0);

    const fetchRates = async () => {
        setFetching(true);
        try {
            const results = await fetchAllRates(date || null);
            const done = results.filter(r => !r.error);
            const failed = results.filter(r => r.error);
            if (!results.length) {
                notify.error(t('fxNoForeignCurrencies'));
            }
            if (done.length) {
                notify.success(t('fxRatesFetched', {list: done.map(r => `${r.code} ${r.rate} (${r.rate_date})`).join(", "), source: done[0].source_label ?? ""}));
            }
            failed.forEach(r => notify.error(`${r.code}: ${r.error}`));
            setVersion(v => v + 1);
        } catch (e) {
            notify.error(e);
        } finally {
            setFetching(false);
        }
    };

    return (
        <div className="app-body">
            <SimpleBar className="nicescroll-bar">
                <div className="container-fluid">
                    {canModule("settings_gl", "create") && (
                        <div className="d-flex flex-wrap align-items-center gap-2 py-3">
                            <Form.Control type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{maxWidth: 180}} aria-label={t('rateDate')} />
                            <Button variant="outline-primary" onClick={() => void fetchRates()} disabled={fetching}>
                                {fetching ? <Spinner size="sm" className="me-2" /> : <RefreshCw size={15} className="me-2" />}{t('fxFetchAllRates')}
                            </Button>
                            <span className="small text-muted">{t('fxFetchAllRatesHint')}</span>
                        </div>
                    )}
                    <AutoGenerateRemoteTable
                        key={`${currentLanguage}-${version}`}
                        useFetcher={useGetAllExchangeRate}
                        params={NO_FILTERS}
                        sort={["rate_date|desc"]}
                        hover
                        onRowClick={(exchangeRate: ExchangeRate) => navigate(`/gl/setup/exchange-rates/${exchangeRate.id}`)}
                        columns={[
                            {
                                accessor: "rate_date",
                                title: t('rateDate'),
                            },
                            {
                                accessor: "currency_id",
                                title: t('currency'),
                                render: (exchangeRate) => exchangeRate.currency ? (
                                    <>
                                        <span className="fw-semibold text-dark">{exchangeRate.currency.code}</span>
                                        <span className="text-muted ms-2">{exchangeRate.currency.name}</span>
                                    </>
                                ) : "-",
                            },
                            {
                                accessor: "rate",
                                title: t('rate'),
                                render: (exchangeRate) => <span className="font-monospace">{exchangeRate.rate}</span>,
                            },
                            {
                                accessor: "source",
                                title: t('fxRateSource'),
                                render: (exchangeRate) => (
                                    <>
                                        {exchangeRate.source === "bnm" ? t('fxProviderBnm') : exchangeRate.source === "frankfurter" ? t('fxProviderEcb') : t('fxSourceManual')}
                                        {exchangeRate.fetched_at && <div className="small text-muted">{t('fxFetchedAt', {when: formatDateTime(exchangeRate.fetched_at)})}</div>}
                                    </>
                                ),
                            },
                            {
                                accessor: "status",
                                title: t('status'),
                                render: (exchangeRate) => (
                                    <Badge bg="light" className={exchangeRate.status === "active" ? "badge-soft-primary" : "badge-soft-danger"}>
                                        {exchangeRate.status === "active" ? t('active') : t('inactive')}
                                    </Badge>
                                ),
                            },
                            {
                                accessor: undefined,
                                title: "",
                                tdClasses: "text-end",
                                render: (exchangeRate, _index, mutate) => exchangeRate.status === "active" && (
                                    <Button
                                        variant="flush-danger"
                                        size="sm"
                                        className="btn-icon btn-rounded"
                                        title={t('delete')}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            confirmAndExecute(async () => {
                                                try {
                                                    await deleteExchangeRate(exchangeRate.id);
                                                    notify.success(t('exchangeRateDeleted'));
                                                    await mutate();
                                                } catch (err) {
                                                    notify.error(err);
                                                }
                                            }, {text: t('exchangeRateDeleteText', {code: exchangeRate.currency?.code ?? "", date: exchangeRate.rate_date})});
                                        }}
                                    >
                                        <Trash2 size={16} />
                                    </Button>
                                ),
                            },
                        ]}
                    />
                </div>
            </SimpleBar>
        </div>
    );
}
