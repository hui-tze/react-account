import React, { ReactNode } from 'react';
import classNames from 'classnames';
import { Breadcrumb, Button } from 'react-bootstrap';
import { ChevronDown, ChevronUp, Info } from 'react-feather';
import { connect } from 'react-redux';
import { useLocation, useMatches } from 'react-router-dom';
import { settingsDescriptionKey } from '@/views/Settings/settings-menu';

import HkTooltip from '@/components/@hk-tooltip/HkTooltip';
import { useSmartTranslation } from '@/hooks/use-translation';
import { translateMenu } from '@/i18n/menu';
import { RootState } from '@/redux/reducer';
import {
    toggleCollapsedNav,
    toggleTopNav,
} from '@/redux/action/Theme';

type ModuleHeaderProps = {
    topNavCollapsed: boolean;
    toggleTopNav: (collapsed: boolean) => void;
    showSidebar: boolean;
    toggleSidebar: () => void;
    appOptions?: ReactNode;
    // where pages' <PageHeader> description / buttons are rendered
    descriptionRef?: (el: HTMLElement | null) => void;
    actionsRef?: (el: HTMLDivElement | null) => void;
    // replaces the last crumb (set by <PageHeader title>)
    title?: string | null;
};

type CustomHandle = {
    title?: string;
    // translation key of the line under the breadcrumb
    description?: string;
    hide?: boolean;
    canNavigate?: boolean;
    module?: string;
};

function generateTitle(pathName: string) {
    const words = pathName.split('/');
    const lastWord = words.pop();

    if (lastWord) {
        return decodeURIComponent(lastWord);
    }

    return null;
}

const ModuleHeader = ({
    topNavCollapsed,
    toggleTopNav,
    showSidebar,
    toggleSidebar,
    appOptions,
    descriptionRef,
    actionsRef,
    title: pageTitle,
}: ModuleHeaderProps) => {
    const { t } = useSmartTranslation();

    const matches = useMatches();
    const { pathname } = useLocation();

    const crumbs = matches.filter((match) => {
        const handle = match.handle as CustomHandle | undefined;

        return !handle?.hide;
    });

    // the page's own <PageHeader description> wins (CSS hides this one then); else the route's, else the settings menu's
    const ownDescription = [...matches].reverse().map((m) => (m.handle as CustomHandle | undefined)?.description).find(Boolean);
    const defaultDescription = ownDescription ?? settingsDescriptionKey(pathname);

    return (
        <header className="app-header">
            <div className="app-header-title">
                <Breadcrumb className="mb-0">
                    {crumbs.map((match, index) => {
                        const handle = match.handle as CustomHandle | undefined;

                        // route titles are menu labels; a bare path segment (e.g. a record id) is shown as is
                        // …or, on the last crumb, the record / report name the page gave (<PageHeader title>)
                        const title = index === crumbs.length - 1 && pageTitle ? pageTitle
                            : handle?.title ? translateMenu(t, handle.title) : generateTitle(match.pathname);

                        if (handle?.canNavigate == null || handle.canNavigate) {
                            return (
                                <Breadcrumb.Item href={match.pathname} key={index}>
                                    {title}
                                </Breadcrumb.Item>
                            );
                        }

                        return (
                            <Breadcrumb.Item href="#" key={index}>
                                {title}
                            </Breadcrumb.Item>
                        );
                    })}

                </Breadcrumb>
                {/* description: an info icon after the last crumb, shown on hover / focus (hidden when there is none) */}
                <span className="app-header-info" tabIndex={0} aria-label={t('Description')}>
                    <Info size={15}/>
                    <span className="app-header-tip" role="tooltip">
                        <span ref={descriptionRef} className="app-header-desc app-header-desc-slot" />
                        {defaultDescription && <span className="app-header-desc app-header-desc-default">{t(defaultDescription)}</span>}
                    </span>
                </span>
            </div>

            <div className="app-options-wrap align-items-center">

                <div ref={actionsRef} className="app-header-actions" />
                {appOptions && <div className="app-header-actions">{appOptions}</div>}

                <Button
                    as="a"
                    variant="flush-dark"
                    className="btn-icon btn-rounded flush-soft-hover hk-navbar-togglable d-sm-inline-block d-none"
                    onClick={() =>
                        toggleTopNav(!topNavCollapsed)
                    }
                >
                    <HkTooltip
                        id="collapse-header"
                        placement={topNavCollapsed ? 'bottom' : 'top'}
                        title="Collapse"
                    >
                        <span className="icon">
                            <span className="feather-icon">
                                {topNavCollapsed ? (
                                    <ChevronDown />
                                ) : (
                                    <ChevronUp />
                                )}
                            </span>
                        </span>
                    </HkTooltip>
                </Button>

            </div>

            <div className={classNames('hk-sidebar-togglable', {active: !showSidebar})} onClick={toggleSidebar}/>

        </header>
    );
};

const mapStateToProps = (state: RootState) => {
    const {
        navCollapsed,
        topNavCollapsed,
        dataHover,
    } = state.theme;

    return {
        navCollapsed,
        topNavCollapsed,
        dataHover,
    };
};

const mapDispatchToProps = {
    toggleCollapsedNav,
    toggleTopNav,
};

export default connect(
    mapStateToProps,
    mapDispatchToProps
)(ModuleHeader);