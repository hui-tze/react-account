import React, {useMemo, useState} from 'react';
import {Outlet, useLocation, useMatches} from 'react-router-dom';

import {ModuleSidebar} from './ModuleSidebar';
import ModuleHeader from './ModuleHeader';
import classNames from 'classnames';
import {SettingsModule} from '@/views/Settings/settings-menu';
import {useAccess} from '@/providers/access';
import {NoAccess} from '@/components/Display/NoAccess';
import {PageHeaderSlotsContext} from './PageHeader';

type ModuleHandle = {
    module?: ModuleName;
    headerOptions?: React.ReactNode;
};

type ModuleName =
    | 'blog'
    | 'gallery'
    | 'invoice'
    | 'chat'
    | 'calendar'
    | 'inventory'
    | 'sales'
    | 'purchases'
    | 'einvoice'
    | 'gl'
    | 'banking'
    | 'dimensions'
    | SettingsModule;

const ModuleLayout = () => {
    const [showSidebar, setShowSidebar] = useState(true);
    // header elements pages render their description / buttons into (see PageHeader)
    const [descriptionSlot, setDescriptionSlot] = useState<HTMLElement | null>(null);
    const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
    const [title, setTitle] = useState<string | null>(null);
    const slots = useMemo(() => ({description: descriptionSlot, actions: actionsSlot, setTitle}), [descriptionSlot, actionsSlot]);
    const matches = useMatches();
    const { pathname } = useLocation();
    const { canPath } = useAccess();

    const moduleMatch = [...matches]
        .reverse()
        .find((match) => {
            const handle = match.handle as ModuleHandle | undefined;

            return handle?.module;
        });

    const module = (
        moduleMatch?.handle as ModuleHandle | undefined
    )?.module;

    const headerOptionsMatch = [...matches]
        .reverse()
        .find((match) => {
            const handle = match.handle as ModuleHandle | undefined;

            return handle?.headerOptions;
        });

    const headerOptions = (
        headerOptionsMatch?.handle as ModuleHandle | undefined
    )?.headerOptions;
    if (!module) {
        return <Outlet />;
    }

    return (
        <div className="hk-pg-body py-0">
            <div className={classNames("app-wrap", "has-sidebar", { "app-sidebar-toggle": !showSidebar })} >

                <ModuleSidebar module={module} />

                <div className="app-content">
                    <div className="app-detail-wrap">
                        <PageHeaderSlotsContext.Provider value={slots}>
                            <ModuleHeader
                                toggleSidebar={() => setShowSidebar(!showSidebar)}
                                showSidebar={showSidebar}
                                appOptions={headerOptions}
                                descriptionRef={setDescriptionSlot}
                                actionsRef={setActionsSlot}
                                title={title}
                            />
                            {/* a screen opened by its address that the user's role doesn't allow */}
                            {canPath(pathname) ? <Outlet /> : <NoAccess />}
                        </PageHeaderSlotsContext.Provider>
                    </div>
                </div>
            </div>

        </div>
    );
};

export default ModuleLayout;