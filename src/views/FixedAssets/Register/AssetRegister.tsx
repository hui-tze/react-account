import {useCallback, useState} from "react";
import {ButtonGroup, Button, Col, Form, Row} from "react-bootstrap";
import type {SWRResponse} from "swr";
import type {PaginationResponse} from "@/apis/pagination";
import {SearchBox} from "@/views/Sales/shared/SearchBox";
import SettingsListPage from "@/views/Settings/shared/SettingsListPage";
import {useSmartTranslation} from "@/hooks/use-translation";
import {formatDate} from "@/utils/display-format";
import {money} from "@/views/GeneralLedger/shared/report-ui";
import {type AssetRow, fixedAssetApi} from "@/apis/requests/fixed-asset-api";
import {assetPath} from "../assets-menu";
import {AssetStateBadge} from "../fa-ui";

const STATES = ["in_use", "fully_depreciated", "disposed", "all"] as const;

/** The asset register: every asset with its cost, accumulated depreciation and book value. */
export function AssetRegister() {
    const {t} = useSmartTranslation();
    const {data: options} = fixedAssetApi.useOptions();
    const [filters, setFilters] = useState({q: "", asset_class_id: "", location_id: "", state: "in_use"});
    const set = (key: keyof typeof filters) => (value: string) => setFilters(f => ({...f, [key]: value}));
    const filterQuery = () => {
        const query = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => v && query.set(k, v));
        return query;
    };
    // totals of everything the filters match (not just the page shown)
    const totalsQuery = filterQuery();
    totalsQuery.set("page", "1");
    totalsQuery.set("per_page", "5");
    const totals = fixedAssetApi.useAssets(totalsQuery).data?.totals;

    const useFetcher = useCallback((params: URLSearchParams) => {
        const query = new URLSearchParams(params);
        Object.entries(filters).forEach(([k, v]) => v && query.set(k, v));
        // eslint-disable-next-line react-hooks/rules-of-hooks
        return fixedAssetApi.useAssets(query) as unknown as SWRResponse<PaginationResponse<AssetRow>>;
    }, [filters]);

    return (
        <SettingsListPage<AssetRow>
            useFetcher={useFetcher}
            editPath={(row) => assetPath(row.id)}
            rowClassName={(row) => row.state === "disposed" || row.state === "voided" ? "text-muted" : undefined}
            toolbar={(
                <>
                    <Row className="filter-bar">
                        <Col md={3}><SearchBox value={filters.q} onChange={set("q")} placeholder={t('fa_searchAssets')} /></Col>
                        <Col md="auto">
                            <Form.Select value={filters.asset_class_id} onChange={(e) => set("asset_class_id")(e.target.value)} aria-label={t('fa_class')}>
                                <option value="">{t('fa_allClasses')}</option>
                                {(options?.classes ?? []).map(c => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
                            </Form.Select>
                        </Col>
                        <Col md="auto">
                            <Form.Select value={filters.location_id} onChange={(e) => set("location_id")(e.target.value)} aria-label={t('fa_location')}>
                                <option value="">{t('fa_allLocations')}</option>
                                {(options?.locations ?? []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                            </Form.Select>
                        </Col>
                        <Col md="auto">
                            <ButtonGroup size="sm">
                                {STATES.map(s => (
                                    <Button key={s} variant={filters.state === s ? "secondary" : "outline-secondary"} onClick={() => set("state")(s)}>
                                        {t(s === "all" ? 'all' : `fa_state_${s}`)}
                                    </Button>
                                ))}
                            </ButtonGroup>
                        </Col>
                    </Row>
                    {totals && (
                        <div className="fxa-totals">
                            <div><span>{t('fa_cost')}</span><strong>{money(totals.cost, false)}</strong></div>
                            <div><span>{t('fa_accumulated')}</span><strong>{money(totals.accumulated, false)}</strong></div>
                            <div><span>{t('fa_bookValue')}</span><strong>{money(totals.book_value, false)}</strong></div>
                        </div>
                    )}
                </>
            )}
            columns={[
                {accessor: "code", title: t('fa_asset'), render: (row) => (
                    <>
                        <div className="fw-semibold text-dark">{row.code}</div>
                        <div className="small">{row.name}{row.serial_no ? <span className="text-muted"> · {row.serial_no}</span> : null}</div>
                    </>
                )},
                {accessor: "class_name", title: t('fa_class'), render: (row) => (
                    <>
                        {row.class_name}
                        <div className="small text-muted text-nowrap">{t('fa_acquired')} {formatDate(row.acquisition_date)}</div>
                    </>
                )},
                {accessor: "location_name", title: t('fa_location'), render: (row) => (
                    <>
                        {row.location_name ?? <span className="text-muted">-</span>}
                        {row.custodian && <div className="small text-muted">{row.custodian}</div>}
                    </>
                )},
                {accessor: "cost", title: t('fa_cost'), tdClasses: "text-end", render: (row) => money(row.cost, false)},
                {accessor: "accumulated", title: t('fa_accumulatedShort'), tdClasses: "text-end", render: (row) => money(row.accumulated, false)},
                {accessor: "book_value", title: t('fa_bookValue'), tdClasses: "text-end fw-semibold", render: (row) => money(row.book_value, false)},
                {accessor: "state", title: t('status'), render: (row) => <AssetStateBadge state={row.state} />},
            ]}
        />
    );
}
